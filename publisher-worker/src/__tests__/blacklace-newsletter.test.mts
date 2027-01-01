import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ownerTestReady} from "../blacklace-newsletter-owner-test.ts";
import {CONSENT_VERSION,MAIL_NOT_BEFORE,newsletterPublicAction,newsletterProcessOneConfirmation,newsletterDeliverOne,newsletterStatus,normalizeNewsletterRequest,type NewsletterStore,type RequestInput} from "../blacklace-newsletter.ts";
const now=MAIL_NOT_BEFORE+1000,issue="blacklace-gazette-2027-01-01-v1";
const flags={manage:"enabled",accepting:"enabled",delivery:"enabled",approvedIssue:issue};
class Fixture implements NewsletterStore {
 email="";id="";state="";confirmHash="";unsubHash="";reserved=false;issueReceipt:string|null=null;requests=0;
 async request(i:RequestInput){this.requests++;if(!this.email){this.email=i.email;this.id=i.id;this.state="pending";}return true;}
 async claimConfirmation(c:string,u:string){if(this.state!=="pending")return null;this.state="confirmation-sending";this.confirmHash=c;this.unsubHash=u;return {id:this.id,email:this.email};}
 async finishConfirmation(_:string,r:string|null){this.state=r?"confirmation-sent":"confirmation-unknown";}
 async confirm(h:string){if(this.state!=="confirmation-sent"||h!==this.confirmHash)return false;this.state="confirmed";this.confirmHash="";return true;}
 async unsubscribe(h:string){if(h!==this.unsubHash||!this.email)return false;this.email="";this.state="";return true;}
 async claimIssue(_:string,u:string){if(this.state!=="confirmed"||this.reserved)return null;this.reserved=true;this.unsubHash=u;return {id:this.id,email:this.email};}
 async isConfirmed(){return this.state==="confirmed";}
 async finishIssue(_:string,__:string,receipt:string|null){this.issueReceipt=receipt;}
}
const request={email:"Fixture@Example.INVALID",consent:true,consentVersion:CONSENT_VERSION,source:"mj"};
test("closed by default, pre-Jan 1 and without explicit consent; signup never invokes sender",async()=>{
 const store=new Fixture();
 assert.equal(newsletterStatus({},now).status,"closed");
 assert.equal(newsletterStatus(flags,now-2000).status,"closed");
 assert.equal((await newsletterPublicAction("request",request,{},store,now)).http,503);
 assert.equal((await newsletterPublicAction("request",{...request,consent:false},flags,store,now)).http,400);
 assert.equal((await newsletterPublicAction("request",{...request,email:"victim@example.invalid\nCc:evil@example.invalid"},flags,store,now)).http,400);
 assert.equal((await newsletterPublicAction("request",request,flags,store,now)).status,"request-accepted");
 assert.equal(store.email,"fixture@example.invalid");assert.equal(store.requests,1);assert.equal(store.state,"pending");
});
test("only actual double opt-in permits one approved and bounded mail; no CC; unsubscribe deletes address",async()=>{
 const store=new Fixture(),mails:{recipientEmail:string;subject:string;body:string}[]=[];
 const send=async(mail:typeof mails[number])=>{mails.push(mail);return "gmail-fixture-123";};
 await newsletterPublicAction("request",request,flags,store,now);
 assert.equal((await newsletterDeliverOne(flags,issue,store,send,now)).status,"no-eligible-or-cap");assert.equal(mails.length,0);
 assert.equal((await newsletterProcessOneConfirmation(flags,store,send,now)).status,"confirmation-sent");
 const token=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1];
 assert.ok(token);assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).status,"confirmed");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).http,409);
 assert.equal((await newsletterDeliverOne({...flags,approvedIssue:""},issue,store,send,now)).http,409);
 assert.equal((await newsletterDeliverOne(flags,issue,store,send,now+8*86400000)).http,409);
 assert.equal((await newsletterDeliverOne(flags,issue,store,send,now)).status,"sent");
 assert.equal(mails.length,2);assert.deepEqual(Object.keys(mails[1]).sort(),["body","recipientEmail","subject"]);
 assert.equal(mails[1].recipientEmail,"fixture@example.invalid");
 assert.equal((await newsletterDeliverOne(flags,issue,store,send,now)).status,"no-eligible-or-cap");
 const unsub=mails[1].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(unsub);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:"b".repeat(64)},flags,store,now)).http,409);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:unsub},{...flags,accepting:"",delivery:""},store,now)).status,"unsubscribed");
 assert.equal(store.email,"");assert.equal((await newsletterDeliverOne(flags,issue,store,send,now)).status,"no-eligible-or-cap");
});
test("uncertain provider result remains reserved, no automatic retry or confirmation",async()=>{
 const store=new Fixture();let token="",calls=0;
 const send=async(mail:{body:string})=>{calls++;token=mail.body.match(/#confirm=([a-f0-9]{64})/)?.[1]??"";return null;};
 await newsletterPublicAction("request",request,flags,store,now);
 assert.equal((await newsletterProcessOneConfirmation(flags,store,send,now)).status,"delivery-unknown-no-retry");
 assert.equal((await newsletterProcessOneConfirmation(flags,store,send,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterPublicAction("confirm",{token},flags,store,now)).http,409);assert.equal(calls,1);
});
test("subscriber who opts out between reservation and delivery is not sent a message",async()=>{
 const store=new Fixture();store.email="fixture@example.invalid";store.state="confirmed";store.isConfirmed=async()=>false;
 const send=async()=>{throw Error("must not send");};
 assert.equal((await newsletterDeliverOne(flags,issue,store,send,now)).status,"consent-withdrawn");
});

test("optional island source is allowlisted, not arbitrary tracking data",()=>{
 for(const source of ["mj","rotas","loft","boutiques","salon-the","birdy","pepin","bnn24","quai","plateau","direct"])
  assert.equal(normalizeNewsletterRequest({...request,source})?.source,source);
 assert.equal(normalizeNewsletterRequest({...request,source:"user-IP-or-id"})?.source,"direct");
});

test("tracked Wrangler acceptance requires DOI, never sends on request, no issue approval or owner test",async()=>{
 const config=readFileSync(new URL("../../wrangler.toml",import.meta.url),"utf8");
 const variable=(name:string)=>new RegExp("^BLACKLACE_NEWSLETTER_"+name+'\\s*=\\s*"([^"]*)"\\s*$',"m").exec(config)?.[1];
 const rollout={manage:variable("MANAGE"),delivery:variable("DELIVERY"),accepting:variable("ACCEPTING"),ownerTest:variable("OWNER_TEST"),approvedIssue:variable("APPROVED_ISSUE")};
 assert.deepEqual(rollout,{manage:"enabled",delivery:"enabled",accepting:"enabled",ownerTest:"disabled",approvedIssue:undefined});
 assert.doesNotMatch(config,/^\s*keep_vars\s*=\s*true\b/m);
 assert.doesNotMatch(config,/^BLACKLACE_NEWSLETTER_APPROVED_ISSUE\s*=/m);
 const store=new Fixture();
 assert.deepEqual(newsletterStatus(rollout,now),{status:"accepting",http:200,consentVersion:CONSENT_VERSION});
 for(const field of ["manage","delivery","accepting"] as const)assert.equal(newsletterStatus({...rollout,[field]:"disabled"},now).status,"closed");
 assert.equal(newsletterStatus({...rollout,ownerTest:"enabled"},now).status,"closed");
 assert.equal((await newsletterPublicAction("request",{...request,consent:false},rollout,store,now)).http,400);
 assert.equal(store.requests,0);
 const neverSend=async()=>{throw Error("must not send");};
 assert.equal((await newsletterProcessOneConfirmation(rollout,store,neverSend,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterDeliverOne(rollout,issue,store,neverSend,now)).status,"edition-not-approved-or-expired");
 assert.equal(ownerTestReady(rollout,now),false);
 assert.equal((await newsletterPublicAction("request",request,rollout,store,now)).status,"request-accepted");
 assert.equal(store.state,"pending");
 const mails:{recipientEmail:string;subject:string;body:string}[]=[];
 const fakeSend=async(mail:typeof mails[number])=>{mails.push(mail);return "gmail-fixture-only";};
 assert.equal(mails.length,0);
 assert.equal((await newsletterPublicAction("confirm",{token:"c".repeat(64)},rollout,store,now)).http,409);
 assert.equal((await newsletterProcessOneConfirmation(rollout,store,fakeSend,now)).status,"confirmation-sent");
 assert.equal(mails.length,1);assert.deepEqual(Object.keys(mails[0]).sort(),["body","recipientEmail","subject"]);
 assert.equal(mails[0].recipientEmail,"fixture@example.invalid");
 const confirm=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1],token=mails[0].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(confirm);assert.ok(token);
 assert.equal((await newsletterPublicAction("confirm",{token:confirm},rollout,store,now)).status,"confirmed");
 assert.equal((await newsletterDeliverOne(rollout,issue,store,neverSend,now)).status,"edition-not-approved-or-expired");
 assert.equal((await newsletterProcessOneConfirmation(rollout,store,neverSend,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterPublicAction("unsubscribe",{token},{...rollout,accepting:"disabled",delivery:"disabled"},store,now)).status,"unsubscribed");
 assert.equal(store.email,"");
});
