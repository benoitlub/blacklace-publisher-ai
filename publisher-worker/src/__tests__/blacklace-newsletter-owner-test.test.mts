import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {CONSENT_VERSION,MAIL_NOT_BEFORE,hashNewsletterToken,newsletterStatus,newsletterDeliveryReady} from "../blacklace-newsletter.ts";
import {OWNER_TEST_EMAIL,OWNER_TEST_APPROVAL,OWNER_TEST_PAGE,ownerTestReady,runOwnerTest,ownerTestTokenAction,type OwnerTestStore} from "../blacklace-newsletter-owner-test.ts";
const now=MAIL_NOT_BEFORE+1000,flags={ownerTest:"enabled"};
const approval={consent:true,consentVersion:CONSENT_VERSION,confirm:OWNER_TEST_APPROVAL};
class Fixture implements OwnerTestStore{
 state:string|null=null;c="";u="";
 async claim(c:string,u:string){if(this.state)return false;this.state="sending";this.c=c;this.u=u;return true;}
 async finish(r:string|null){if(this.state==="sending")this.state=r?"sent":"unknown";}
 async confirm(h:string){if(this.state!=="sent"||h!==this.c)return false;this.state="confirmed";this.c="";return true;}
 async withdraw(h:string){if(!this.state||h!==this.u)return false;this.state="withdrawn";this.c=this.u="";return true;}
 async status(){return this.state;}
}
test("owner address is the exact hash already enforced by verified Google owner auth",async()=>{
 const code=await readFile(new URL("../poulpe-google-owner.ts",import.meta.url),"utf8");
 const allowed=/OWNER_EMAIL_SHA256 = "([a-f0-9]{64})"/.exec(code)?.[1];
 assert.ok(allowed);assert.equal(await hashNewsletterToken(OWNER_TEST_EMAIL),allowed);
 assert.match(code,/claims\.email_verified !== true/);
});
test("owner proof remains closed by default, before Jan1, or with any production flag; explicit verified owner approval required",async()=>{
 const store=new Fixture(),send=async()=>{throw Error("must not send");};
 for(const mixed of [{},{ownerTest:"enabled",manage:"enabled"},{ownerTest:"enabled",accepting:"enabled"},{ownerTest:"enabled",delivery:"enabled"},{ownerTest:"enabled",approvedIssue:"some"}]){
  assert.equal(ownerTestReady(mixed,now),false);
  assert.equal((await runOwnerTest(mixed,true,approval,store,send,now)).http,503);
 }
 assert.equal(ownerTestReady(flags,now-2000),false);
 const both={...flags,manage:"enabled",accepting:"enabled",delivery:"enabled"};
 assert.equal(newsletterStatus(both,now).status,"closed");assert.equal(newsletterDeliveryReady(both,now),false);
 assert.equal((await runOwnerTest(flags,false,approval,store,send,now)).http,403);
 assert.equal((await runOwnerTest(flags,true,{...approval,recipientEmail:"other@example.invalid"},store,send,now)).http,400);
 assert.equal((await runOwnerTest(flags,true,{...approval,consent:false},store,send,now)).http,400);
 assert.equal(store.state,null);
});
test("one fixed-address synthetic confirmation, no CC/BCC, explicit action and withdrawal, no repeat",async()=>{
 const store=new Fixture(),mails:{recipientEmail:string;subject:string;body:string}[]=[];
 const send=async(mail:typeof mails[number])=>{mails.push(mail);return "gmail-fixture-owner";};
 const outcomes=await Promise.all([runOwnerTest(flags,true,approval,store,send,now),runOwnerTest(flags,true,approval,store,send,now)]);
 assert.equal(outcomes.filter(x=>x.status==="owner-test-confirmation-sent").length,1);assert.equal(mails.length,1);
 assert.deepEqual(Object.keys(mails[0]).sort(),["body","recipientEmail","subject"]);
 assert.equal(mails[0].recipientEmail,OWNER_TEST_EMAIL);assert.ok(mails[0].body.includes(OWNER_TEST_PAGE));
 const token=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1],unsub=mails[0].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];
 assert.ok(token&&unsub);
 assert.equal((await ownerTestTokenAction(flags,"confirm",{token:"b".repeat(64)},store,now)).http,409);
 assert.equal((await ownerTestTokenAction(flags,"confirm",{token},store,now)).status,"owner-test-confirmed");
 assert.equal((await ownerTestTokenAction(flags,"confirm",{token},store,now)).http,409);
 assert.equal((await ownerTestTokenAction(flags,"unsubscribe",{token:unsub},store,now)).status,"owner-test-withdrawn");
 assert.equal((await runOwnerTest(flags,true,approval,store,send,now)).http,409);assert.equal(mails.length,1);
});
test("unknown provider result cannot be replayed or confirmed",async()=>{
 const store=new Fixture();let token="",calls=0;
 const send=async(mail:{body:string})=>{calls++;token=mail.body.match(/#confirm=([a-f0-9]{64})/)?.[1]??"";return null;};
 assert.equal((await runOwnerTest(flags,true,approval,store,send,now)).status,"owner-test-unknown-no-retry");
 assert.equal((await runOwnerTest(flags,true,approval,store,send,now)).http,409);
 assert.equal((await ownerTestTokenAction(flags,"confirm",{token},store,now)).http,409);assert.equal(calls,1);
});
