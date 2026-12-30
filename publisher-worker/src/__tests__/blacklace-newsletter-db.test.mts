import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import pg from "pg";
import type {NeonQueryFunction} from "@neondatabase/serverless";
import {newsletterStore} from "../blacklace-newsletter-db.ts";
import {CONSENT_VERSION,MAIL_NOT_BEFORE,newsletterPublicAction,newsletterProcessOneConfirmation,newsletterDeliverOne} from "../blacklace-newsletter.ts";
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
 const store=newsletterStore(tag as unknown as NeonQueryFunction<false,false>);
 const recipient="newsletter-fixture@example.invalid",request={email:recipient,consent:true,consentVersion:CONSENT_VERSION,source:"bnn24"};
 const mails:{recipientEmail:string;subject:string;body:string}[]=[];
 const send=async(mail:typeof mails[number])=>{mails.push(mail);return "gmail-fixture-"+mails.length;};
 for(let i=0;i<10;i++)assert.equal((await newsletterPublicAction("request",request,flags,store,now)).status,"request-accepted");
 assert.equal((await newsletterPublicAction("request",request,flags,store,now)).http,429);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM blacklace_newsletter_contacts")).rows[0].n,1);
 assert.equal((await newsletterDeliverOne(flags,id,store,send,now)).status,"no-eligible-or-cap");
 const confirms=await Promise.all([newsletterProcessOneConfirmation(flags,store,send,now),newsletterProcessOneConfirmation(flags,store,send,now)]);
 assert.equal(confirms.filter(x=>x.status==="confirmation-sent").length,1);assert.equal(mails.length,1);
 const token=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1];assert.ok(token);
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
});
