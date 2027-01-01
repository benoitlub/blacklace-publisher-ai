import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import pg from "pg";
import type {NeonQueryFunction} from "@neondatabase/serverless";
import {newsletterStore,newsletterSchemaReady,pruneNewsletter,hasEligibleNewsletterConfirmation} from "../blacklace-newsletter-db.ts";
import {CONSENT_VERSION,MAIL_NOT_BEFORE,newsletterPublicAction,newsletterProcessOneConfirmation,newsletterDeliverOne,newsletterStatus,hashNewsletterToken} from "../blacklace-newsletter.ts";
const now=MAIL_NOT_BEFORE+1000,id="blacklace-gazette-2027-01-01-v1";
const flags={manage:"enabled",accepting:"enabled",delivery:"enabled",approvedIssue:id};
test("isolated PostgreSQL: quota, real consent, deduplication, deletion and no send without opt-in",{skip:!process.env.BLACKLACE_NEWSLETTER_TEST_DATABASE_URL},async t=>{
 const url=new URL(process.env.BLACKLACE_NEWSLETTER_TEST_DATABASE_URL!);
 assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname==="/gazette_test","require a local disposable Gazette DB");
 const pool=new pg.Pool({connectionString:process.env.BLACKLACE_NEWSLETTER_TEST_DATABASE_URL});
 t.after(async()=>pool.end());
 await pool.query(await readFile(new URL("../../migrations/blacklace-newsletter-v1.sql",import.meta.url),"utf8"));
 // Never point at a real DB: workflow creates a disposable DB, with an explicit dedicated URL.
 const tag=async(parts:TemplateStringsArray,...values:unknown[])=>{
  const statement=parts.reduce((s,p,i)=>s+(i?"$"+i:"")+p,"");
  return (await pool.query(statement,values)).rows;
 };
 const db=tag as unknown as NeonQueryFunction<false,false>;
 const store=newsletterStore(db);
 const tracked=await readFile(new URL("../../wrangler.toml",import.meta.url),"utf8");
 const value=(name:string)=>new RegExp("^BLACKLACE_NEWSLETTER_"+name+'\\s*=\\s*"([^"]*)"\\s*
 assert.equal(await newsletterSchemaReady(db),true);
 assert.equal(await hasEligibleNewsletterConfirmation(db),false);
 const recipient="newsletter-fixture@example.invalid",request={email:recipient,consent:true,consentVersion:CONSENT_VERSION,source:"bnn24"};
 const mails:{recipientEmail:string;subject:string;body:string}[]=[];
 const send=async(mail:typeof mails[number])=>{mails.push(mail);return "gmail-fixture-"+mails.length;};
 assert.equal((await newsletterPublicAction("request",{...request,consent:false},durable,store,now)).http,400);
 assert.equal((await newsletterProcessOneConfirmation(durable,store,send,now)).status,"no-eligible-or-cap");
 assert.equal(mails.length,0);
 for(let i=0;i<10;i++)assert.equal((await newsletterPublicAction("request",request,durable,store,now)).status,"request-accepted");
 assert.equal(mails.length,0);
 assert.equal((await newsletterPublicAction("request",request,flags,store,now)).http,429);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM blacklace_newsletter_contacts")).rows[0].n,1);
 assert.equal(await hasEligibleNewsletterConfirmation(db),true);
 assert.equal((await newsletterDeliverOne(flags,id,store,send,now)).status,"no-eligible-or-cap");
 const confirms=await Promise.all([newsletterProcessOneConfirmation(durable,store,send,now),newsletterProcessOneConfirmation(durable,store,send,now)]);
 assert.equal(confirms.filter(x=>x.status==="confirmation-sent").length,1);assert.equal(mails.length,1);
 const token=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1];assert.ok(token);
 await pool.query("UPDATE blacklace_newsletter_contacts SET confirmation_expires_at=now()-interval '1 second'");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).http,409);
 await pool.query("UPDATE blacklace_newsletter_contacts SET confirmation_expires_at=now()+interval '1 minute'");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).status,"confirmed");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).http,409);
 assert.equal((await newsletterDeliverOne(durable,id,store,send,now)).status,"edition-not-approved-or-expired");
 assert.equal(mails.length,1);
 const deliveries=await Promise.all([newsletterDeliverOne(flags,id,store,send,now),newsletterDeliverOne(flags,id,store,send,now)]);
 assert.equal(deliveries.filter(x=>x.status==="sent").length,1);assert.equal(mails.length,2);
 assert.equal(mails[1].recipientEmail,recipient);
 const unsub=mails[1].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(unsub);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:unsub},flags,store,now)).status,"unsubscribed");
 assert.equal((await newsletterDeliverOne(flags,id,store,send,now)).status,"no-eligible-or-cap");
 for(const table of ["blacklace_newsletter_contacts","blacklace_newsletter_unsubscribe_tokens","blacklace_newsletter_deliveries"])assert.equal((await pool.query("SELECT count(*)::int n FROM "+table)).rows[0].n,0);
 // Even trusted calls cannot exceed 20 provider reservations per UTC day.
 await pool.query("DELETE FROM blacklace_newsletter_request_quota");
 assert.equal((await newsletterPublicAction("request",request,flags,store,now)).status,"request-accepted");
 await pool.query("UPDATE blacklace_newsletter_send_quota SET attempts=20");
 assert.equal((await newsletterProcessOneConfirmation(flags,store,send,now)).status,"no-eligible-or-cap");
 assert.equal(mails.length,2);
 assert.equal((await pool.query("SELECT status FROM blacklace_newsletter_contacts")).rows[0].status,"pending");
 assert.equal(await hasEligibleNewsletterConfirmation(db),false);
 // In the disposable DB only, create expired and current contacts plus quotas.
 // A confirmed contact remains even after seven days; only the abandoned one
 // and its token cascade. Quotas at 30 days and today remain intact.
 const older="00000000-0000-4000-8000-000000000001", active="00000000-0000-4000-8000-000000000002", recent="00000000-0000-4000-8000-000000000003";
 await pool.query("INSERT INTO blacklace_newsletter_contacts(id,email,source,consent_version,status,requested_at,confirmed_at) VALUES($1,'old-fixture@example.invalid','direct',$4,'confirmation-unknown',now()-interval '8 days',NULL),($2,'active-fixture@example.invalid','direct',$4,'confirmed',now()-interval '8 days',now()-interval '7 days'),($3,'recent-fixture@example.invalid','direct',$4,'pending',now()-interval '6 days',NULL)",[older,active,recent,CONSENT_VERSION]);
 await pool.query("INSERT INTO blacklace_newsletter_unsubscribe_tokens(contact_id,token_hash) VALUES($1,'fixture-old'),($2,'fixture-active')",[older,active]);
 await pool.query("INSERT INTO blacklace_newsletter_request_quota(day,attempts) VALUES(timezone('UTC',now())::date-31,1),(timezone('UTC',now())::date-30,1)");
 await pool.query("INSERT INTO blacklace_newsletter_send_quota(day,attempts) VALUES(timezone('UTC',now())::date-31,1),(timezone('UTC',now())::date-30,1)");
 await pruneNewsletter(db);
 assert.deepEqual((await pool.query("SELECT id::text id FROM blacklace_newsletter_contacts WHERE id IN ($1,$2,$3) ORDER BY id",[older,active,recent])).rows.map(x=>x.id),[active,recent]);
 assert.deepEqual((await pool.query("SELECT token_hash FROM blacklace_newsletter_unsubscribe_tokens WHERE token_hash LIKE 'fixture-%' ORDER BY token_hash")).rows.map(x=>x.token_hash),["fixture-active"]);
 for(const table of ["blacklace_newsletter_request_quota","blacklace_newsletter_send_quota"]){
  const checks=await pool.query("SELECT (timezone('UTC',now())::date-day)::int age FROM "+table+" ORDER BY age");
  assert.deepEqual(checks.rows.map(x=>x.age),[0,30]);
 }
 assert.equal(await hasEligibleNewsletterConfirmation(db),false);
 // Actual PostgreSQL withdrawal still works when acceptance and delivery are paused.
 const withdrawalToken="c".repeat(64),withdrawalHash=await hashNewsletterToken(withdrawalToken);
 await pool.query("INSERT INTO blacklace_newsletter_unsubscribe_tokens(contact_id,token_hash) VALUES($1,$2)",[active,withdrawalHash]);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:withdrawalToken},{...durable,accepting:"disabled",delivery:"disabled"},store,now)).status,"unsubscribed");
 assert.equal((await pool.query("SELECT 1 FROM blacklace_newsletter_contacts WHERE id=$1",[active])).rowCount,0);
 // A missing isolated relation cannot produce a ready response (and cannot be
 // recreated by a public request). Roll back the TEMP schema change.
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  await client.query("DROP TABLE blacklace_newsletter_deliveries");
  const txTag=async(parts:TemplateStringsArray,...values:unknown[])=>{
   const statement=parts.reduce((s,p,i)=>s+(i?"$"+i:"")+p,"");
   return (await client.query(statement,values)).rows;
  };
  assert.equal(await newsletterSchemaReady(txTag as unknown as NeonQueryFunction<false,false>),false);
 }finally{await client.query("ROLLBACK");client.release();}
});

test("maintenance fails closed if SQL is unavailable; no fallback or retry",async()=>{
 let calls=0;
 const unavailable=async()=>{calls++;throw Error("fixture-db-unavailable")};
 await assert.rejects(pruneNewsletter(unavailable as unknown as NeonQueryFunction<false,false>),/fixture-db-unavailable/);
 assert.equal(calls,1);
});
,"m").exec(tracked)?.[1];
 const durable={manage:value("MANAGE"),delivery:value("DELIVERY"),accepting:value("ACCEPTING"),ownerTest:value("OWNER_TEST"),approvedIssue:value("APPROVED_ISSUE")};
 assert.equal(newsletterStatus(durable,now).status,"accepting");
 assert.equal(durable.approvedIssue,undefined);
 assert.equal(await newsletterSchemaReady(db),true);
 assert.equal(await hasEligibleNewsletterConfirmation(db),false);
 const recipient="newsletter-fixture@example.invalid",request={email:recipient,consent:true,consentVersion:CONSENT_VERSION,source:"bnn24"};
 const mails:{recipientEmail:string;subject:string;body:string}[]=[];
 const send=async(mail:typeof mails[number])=>{mails.push(mail);return "gmail-fixture-"+mails.length;};
 for(let i=0;i<10;i++)assert.equal((await newsletterPublicAction("request",request,flags,store,now)).status,"request-accepted");
 assert.equal((await newsletterPublicAction("request",request,flags,store,now)).http,429);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM blacklace_newsletter_contacts")).rows[0].n,1);
 assert.equal(await hasEligibleNewsletterConfirmation(db),true);
 assert.equal((await newsletterDeliverOne(flags,id,store,send,now)).status,"no-eligible-or-cap");
 const confirms=await Promise.all([newsletterProcessOneConfirmation(flags,store,send,now),newsletterProcessOneConfirmation(flags,store,send,now)]);
 assert.equal(confirms.filter(x=>x.status==="confirmation-sent").length,1);assert.equal(mails.length,1);
 const token=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1];assert.ok(token);
 await pool.query("UPDATE blacklace_newsletter_contacts SET confirmation_expires_at=now()-interval '1 second'");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).http,409);
 await pool.query("UPDATE blacklace_newsletter_contacts SET confirmation_expires_at=now()+interval '1 minute'");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).status,"confirmed");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).http,409);
 const deliveries=await Promise.all([newsletterDeliverOne(flags,id,store,send,now),newsletterDeliverOne(flags,id,store,send,now)]);
 assert.equal(deliveries.filter(x=>x.status==="sent").length,1);assert.equal(mails.length,2);
 assert.equal(mails[1].recipientEmail,recipient);
 const unsub=mails[1].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(unsub);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:unsub},flags,store,now)).status,"unsubscribed");
 assert.equal((await newsletterDeliverOne(flags,id,store,send,now)).status,"no-eligible-or-cap");
 for(const table of ["blacklace_newsletter_contacts","blacklace_newsletter_unsubscribe_tokens","blacklace_newsletter_deliveries"])assert.equal((await pool.query("SELECT count(*)::int n FROM "+table)).rows[0].n,0);
 // Even trusted calls cannot exceed 20 provider reservations per UTC day.
 await pool.query("DELETE FROM blacklace_newsletter_request_quota");
 assert.equal((await newsletterPublicAction("request",request,flags,store,now)).status,"request-accepted");
 await pool.query("UPDATE blacklace_newsletter_send_quota SET attempts=20");
 assert.equal((await newsletterProcessOneConfirmation(flags,store,send,now)).status,"no-eligible-or-cap");
 assert.equal(mails.length,2);
 assert.equal((await pool.query("SELECT status FROM blacklace_newsletter_contacts")).rows[0].status,"pending");
 assert.equal(await hasEligibleNewsletterConfirmation(db),false);
 // In the disposable DB only, create expired and current contacts plus quotas.
 // A confirmed contact remains even after seven days; only the abandoned one
 // and its token cascade. Quotas at 30 days and today remain intact.
 const older="00000000-0000-4000-8000-000000000001", active="00000000-0000-4000-8000-000000000002", recent="00000000-0000-4000-8000-000000000003";
 await pool.query("INSERT INTO blacklace_newsletter_contacts(id,email,source,consent_version,status,requested_at,confirmed_at) VALUES($1,'old-fixture@example.invalid','direct',$4,'confirmation-unknown',now()-interval '8 days',NULL),($2,'active-fixture@example.invalid','direct',$4,'confirmed',now()-interval '8 days',now()-interval '7 days'),($3,'recent-fixture@example.invalid','direct',$4,'pending',now()-interval '6 days',NULL)",[older,active,recent,CONSENT_VERSION]);
 await pool.query("INSERT INTO blacklace_newsletter_unsubscribe_tokens(contact_id,token_hash) VALUES($1,'fixture-old'),($2,'fixture-active')",[older,active]);
 await pool.query("INSERT INTO blacklace_newsletter_request_quota(day,attempts) VALUES(timezone('UTC',now())::date-31,1),(timezone('UTC',now())::date-30,1)");
 await pool.query("INSERT INTO blacklace_newsletter_send_quota(day,attempts) VALUES(timezone('UTC',now())::date-31,1),(timezone('UTC',now())::date-30,1)");
 await pruneNewsletter(db);
 assert.deepEqual((await pool.query("SELECT id::text id FROM blacklace_newsletter_contacts WHERE id IN ($1,$2,$3) ORDER BY id",[older,active,recent])).rows.map(x=>x.id),[active,recent]);
 assert.deepEqual((await pool.query("SELECT token_hash FROM blacklace_newsletter_unsubscribe_tokens WHERE token_hash LIKE 'fixture-%' ORDER BY token_hash")).rows.map(x=>x.token_hash),["fixture-active"]);
 for(const table of ["blacklace_newsletter_request_quota","blacklace_newsletter_send_quota"]){
  const checks=await pool.query("SELECT (timezone('UTC',now())::date-day)::int age FROM "+table+" ORDER BY age");
  assert.deepEqual(checks.rows.map(x=>x.age),[0,30]);
 }
 assert.equal(await hasEligibleNewsletterConfirmation(db),false);
 // The tracked durable deployment configuration must preserve withdrawal in
 // actual PostgreSQL, even with both acceptance and delivery closed.
 const tracked=await readFile(new URL("../../wrangler.toml",import.meta.url),"utf8");
 const value=(name:string)=>new RegExp("^BLACKLACE_NEWSLETTER_"+name+'\\s*=\\s*"([^"]*)"\\s*$',"m").exec(tracked)?.[1];
 const durable={manage:value("MANAGE"),delivery:value("DELIVERY"),accepting:value("ACCEPTING"),ownerTest:value("OWNER_TEST")};
 const withdrawalToken="c".repeat(64),withdrawalHash=await hashNewsletterToken(withdrawalToken);
 await pool.query("INSERT INTO blacklace_newsletter_unsubscribe_tokens(contact_id,token_hash) VALUES($1,$2)",[active,withdrawalHash]);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:withdrawalToken},durable,store,now)).status,"unsubscribed");
 assert.equal((await pool.query("SELECT 1 FROM blacklace_newsletter_contacts WHERE id=$1",[active])).rowCount,0);
 // A missing isolated relation cannot produce a ready response (and cannot be
 // recreated by a public request). Roll back the TEMP schema change.
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  await client.query("DROP TABLE blacklace_newsletter_deliveries");
  const txTag=async(parts:TemplateStringsArray,...values:unknown[])=>{
   const statement=parts.reduce((s,p,i)=>s+(i?"$"+i:"")+p,"");
   return (await client.query(statement,values)).rows;
  };
  assert.equal(await newsletterSchemaReady(txTag as unknown as NeonQueryFunction<false,false>),false);
 }finally{await client.query("ROLLBACK");client.release();}
});

test("maintenance fails closed if SQL is unavailable; no fallback or retry",async()=>{
 let calls=0;
 const unavailable=async()=>{calls++;throw Error("fixture-db-unavailable")};
 await assert.rejects(pruneNewsletter(unavailable as unknown as NeonQueryFunction<false,false>),/fixture-db-unavailable/);
 assert.equal(calls,1);
});
