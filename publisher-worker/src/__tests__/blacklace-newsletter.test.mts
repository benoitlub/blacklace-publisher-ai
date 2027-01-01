import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ownerTestReady} from "../blacklace-newsletter-owner-test.ts";
import {CONSENT_VERSION,MAIL_NOT_BEFORE,newsletterPublicAction,newsletterProcessOneConfirmation,newsletterDeliverOne,newsletterStatus,normalizeNewsletterRequest,newsletterGmailArguments,approvedNaturalGazetteIssue,newsletterPublicIssueGate,type NewsletterMail,type NewsletterStore,type RequestInput} from "../blacklace-newsletter.ts";
import {ILLUSTRATED_GAZETTE_ID,ILLUSTRATED_GAZETTE_IMAGES,renderIllustratedGazette} from "../blacklace-gazette-illustrated.ts";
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

test("tracked Wrangler exact v2 window requires DOI, excludes v1, no owner test, no send on request",async()=>{
 const config=readFileSync(new URL("../../wrangler.toml",import.meta.url),"utf8");
 const variable=(name:string)=>new RegExp("^BLACKLACE_NEWSLETTER_"+name+'\\s*=\\s*"([^"]*)"\\s*$',"m").exec(config)?.[1];
 const rollout={manage:variable("MANAGE"),delivery:variable("DELIVERY"),accepting:variable("ACCEPTING"),ownerTest:variable("OWNER_TEST"),approvedIssue:variable("APPROVED_ISSUE")};
 assert.deepEqual(rollout,{manage:"enabled",delivery:"enabled",accepting:"enabled",ownerTest:"disabled",approvedIssue:ILLUSTRATED_GAZETTE_ID});
 assert.doesNotMatch(config,/^\s*keep_vars\s*=\s*true\b/m);
 assert.equal((config.match(/^BLACKLACE_NEWSLETTER_APPROVED_ISSUE\s*=/gm)||[]).length,1);
 const store=new Fixture();
 assert.deepEqual(newsletterStatus(rollout,now),{status:"accepting",http:200,consentVersion:CONSENT_VERSION});
 assert.deepEqual(newsletterPublicIssueGate(rollout,now),{issueId:ILLUSTRATED_GAZETTE_ID});
 assert.deepEqual(newsletterPublicIssueGate(rollout,Date.parse("2027-01-08T23:00:00Z")),{});
 assert.equal(approvedNaturalGazetteIssue(rollout,issue,now),null);
 for(const field of ["manage","delivery","accepting"] as const)assert.equal(newsletterStatus({...rollout,[field]:"disabled"},now).status,"closed");
 assert.equal(newsletterStatus({...rollout,ownerTest:"enabled"},now).status,"closed");
 assert.equal((await newsletterPublicAction("request",{...request,consent:false},rollout,store,now)).http,400);
 assert.equal(store.requests,0);
 const neverSend=async()=>{throw Error("must not send");};
 assert.equal((await newsletterProcessOneConfirmation(rollout,store,neverSend,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterDeliverOne(rollout,ILLUSTRATED_GAZETTE_ID,store,neverSend,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterDeliverOne(rollout,issue,store,neverSend,now)).status,"edition-not-approved-or-expired");
 assert.equal(ownerTestReady(rollout,now),false);
 assert.equal((await newsletterPublicAction("request",request,rollout,store,now)).status,"request-accepted");
 assert.equal(store.state,"pending");
 assert.equal((await newsletterDeliverOne(rollout,ILLUSTRATED_GAZETTE_ID,store,neverSend,now)).status,"no-eligible-or-cap");
 const mails:NewsletterMail[]=[];
 const fakeSend=async(mail:NewsletterMail)=>{mails.push(mail);return "gmail-fixture-only";};
 assert.equal(mails.length,0);
 assert.equal((await newsletterPublicAction("confirm",{token:"c".repeat(64)},rollout,store,now)).http,409);
 assert.equal((await newsletterProcessOneConfirmation(rollout,store,fakeSend,now)).status,"confirmation-sent");
 assert.equal(mails.length,1);assert.deepEqual(Object.keys(mails[0]).sort(),["body","recipientEmail","subject"]);
 assert.equal(mails[0].recipientEmail,"fixture@example.invalid");
 const confirm=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1],token=mails[0].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(confirm);assert.ok(token);
 assert.equal((await newsletterPublicAction("confirm",{token:confirm},rollout,store,now)).status,"confirmed");
 assert.equal((await newsletterDeliverOne(rollout,issue,store,neverSend,now)).status,"edition-not-approved-or-expired");
 assert.equal((await newsletterProcessOneConfirmation(rollout,store,neverSend,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterDeliverOne(rollout,ILLUSTRATED_GAZETTE_ID,store,fakeSend,now)).status,"sent");
 assert.equal(mails.length,2);assert.equal(newsletterGmailArguments(mails[1]).is_html,true);
 assert.equal((await newsletterDeliverOne(rollout,ILLUSTRATED_GAZETTE_ID,store,neverSend,now)).status,"no-eligible-or-cap");
 assert.equal((await newsletterDeliverOne(rollout,ILLUSTRATED_GAZETTE_ID,store,neverSend,Date.parse("2027-01-08T23:00:00Z"))).status,"edition-not-approved-or-expired");
 const editionUnsub=mails[1].body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(editionUnsub);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:editionUnsub},{...rollout,accepting:"disabled",delivery:"disabled"},store,now)).status,"unsubscribed");
 assert.equal(store.email,"");
});

test("illustrated v2 requires its own approval and exact Gmail HTML contract; ordinary confirmations stay plain",async()=>{
 const store=new Fixture(),mails:NewsletterMail[]=[];
 const send=async(mail:NewsletterMail)=>{mails.push(mail);return "gmail-fixture-html";};
 const v2flags={...flags,approvedIssue:ILLUSTRATED_GAZETTE_ID};
 await newsletterPublicAction("request",request,v2flags,store,now);
 assert.equal((await newsletterDeliverOne(flags,ILLUSTRATED_GAZETTE_ID,store,send,now)).status,"edition-not-approved-or-expired");
 assert.equal((await newsletterDeliverOne({...v2flags,approvedIssue:undefined},ILLUSTRATED_GAZETTE_ID,store,send,now)).status,"edition-not-approved-or-expired");
 assert.equal((await newsletterDeliverOne(v2flags,issue,store,send,now)).status,"edition-not-approved-or-expired");
 assert.equal((await newsletterDeliverOne(v2flags,ILLUSTRATED_GAZETTE_ID,store,send,now)).status,"no-eligible-or-cap");
 assert.equal(mails.length,0);
 assert.equal((await newsletterProcessOneConfirmation(v2flags,store,send,now)).status,"confirmation-sent");
 const plain=newsletterGmailArguments(mails[0]);
 assert.deepEqual(Object.keys(plain).sort(),["body","is_html","recipient_email","subject","user_id"]);
 assert.equal(plain.is_html,false);
 const token=mails[0].body.match(/#confirm=([a-f0-9]{64})/)?.[1];assert.ok(token);
 assert.equal((await newsletterPublicAction("confirm",{token},v2flags,store,now)).status,"confirmed");
 assert.equal((await newsletterDeliverOne(v2flags,ILLUSTRATED_GAZETTE_ID,store,send,now)).status,"sent");
 assert.equal(mails.length,2);
 const html=newsletterGmailArguments(mails[1]);
 assert.deepEqual(Object.keys(html).sort(),["body","include_signature","is_html","recipient_email","subject","user_id"]);
 assert.equal(html.is_html,true);assert.equal(html.include_signature,false);assert.equal(html.recipient_email,"fixture@example.invalid");
 assert.equal((await newsletterDeliverOne(v2flags,ILLUSTRATED_GAZETTE_ID,store,send,now)).status,"no-eligible-or-cap");
 const unsub=html.body.match(/#unsubscribe=([a-f0-9]{64})/)?.[1];assert.ok(unsub);
 assert.equal((await newsletterPublicAction("unsubscribe",{token:unsub},v2flags,store,now)).status,"unsubscribed");
 assert.equal(store.email,"");assert.equal(mails.length,2);
});

test("v2 markup uses three fixed public JPEG images, meaningful captions and no tracking or individual asset URLs",()=>{
 const mockUnsubscribe="https://benoitlub.github.io/blacklace-echo/newsletter/#unsubscribe="+"c".repeat(64);
 const secondUnsubscribe=mockUnsubscribe.replace(/c{64}$/,"d".repeat(64));
 const html=renderIllustratedGazette(mockUnsubscribe);
 const images=[...html.matchAll(/<img src="([^"]+)" width="552" height="(\d+)" alt="([^"]+)"/g)];
 assert.equal(images.length,3);
 assert.deepEqual(images.map(m=>m[1]),Object.values(ILLUSTRATED_GAZETTE_IMAGES).map(a=>a.src));
 assert.deepEqual(images.map(m=>m[3]),Object.values(ILLUSTRATED_GAZETTE_IMAGES).map(a=>a.alt));
 for(const image of images){assert.ok(Number(image[2])>=300);assert.match(image[1],/^https:\/\/benoitlub\.github\.io\/blacklace-echo\/newsletter\/images\/[a-z]+\.jpg$/);}
 assert.doesNotMatch(html,/<(?:script|iframe|form|object|embed)\b|\bcid:|\bdata:image|tracking_pixel/i);
 assert.ok(html.includes("Lire la Gazette sur le site"));
 assert.ok(html.includes("pas des contributions autonomes attestées"));
 assert.equal(html.split(mockUnsubscribe).length,2);
 assert.equal(html.replace(mockUnsubscribe,secondUnsubscribe),renderIllustratedGazette(secondUnsubscribe));
});

test("natural v2 gate is empty for v1, no approval, pause and expiry",()=>{
 const v2={...flags,approvedIssue:ILLUSTRATED_GAZETTE_ID};
 assert.deepEqual(newsletterPublicIssueGate(flags,now),{});
 assert.deepEqual(newsletterPublicIssueGate({...v2,approvedIssue:undefined},now),{});
 assert.deepEqual(newsletterPublicIssueGate(v2,now),{issueId:ILLUSTRATED_GAZETTE_ID});
 assert.deepEqual(newsletterPublicIssueGate({...v2,accepting:"disabled"},now),{});
 assert.deepEqual(newsletterPublicIssueGate(v2,Date.parse("2027-01-08T23:00:00Z")),{});
 assert.equal(approvedNaturalGazetteIssue(flags,issue,now),null);
 assert.equal(approvedNaturalGazetteIssue(v2,ILLUSTRATED_GAZETTE_ID,Date.parse("2027-01-08T23:00:00Z")),null);
});
test("no sender prep without claim; after prep withdrawal or expiry prevents transport and ambiguity never retries",async t=>{
 let clock=now;t.mock.method(Date,"now",()=>clock);
 const v2={...flags,approvedIssue:ILLUSTRATED_GAZETTE_ID};
 let prepared=0,sent=0;
 const send=async()=>{sent++;return "gmail-fixture-receipt";};
 const ready=async()=>{prepared++;};
 const store=new Fixture();
 assert.equal((await newsletterDeliverOne(v2,ILLUSTRATED_GAZETTE_ID,store,send,clock,ready)).status,"no-eligible-or-cap");assert.equal(prepared,0);
 store.state="confirmed";store.email="fixture@example.invalid";
 assert.equal((await newsletterDeliverOne(v2,ILLUSTRATED_GAZETTE_ID,store,send,clock,async()=>{prepared++;store.state="";})).status,"consent-withdrawn");
 assert.equal(sent,0);assert.equal(prepared,1);
 const expired=new Fixture();expired.state="confirmed";expired.email="fixture@example.invalid";
 assert.equal((await newsletterDeliverOne(v2,ILLUSTRATED_GAZETTE_ID,expired,send,clock,async()=>{prepared++;clock=Date.parse("2027-01-08T23:00:00Z");})).status,"edition-not-approved-or-expired");
 assert.equal(sent,0);
 clock=now;const uncertain=new Fixture();uncertain.state="confirmed";uncertain.email="fixture@example.invalid";
 assert.equal((await newsletterDeliverOne(v2,ILLUSTRATED_GAZETTE_ID,uncertain,send,clock,async()=>{prepared++;throw Error("fixture unavailable");})).status,"delivery-unknown-no-retry");
 assert.equal((await newsletterDeliverOne(v2,ILLUSTRATED_GAZETTE_ID,uncertain,send,clock,ready)).status,"no-eligible-or-cap");
 assert.equal(sent,0);assert.equal(prepared,3);
});
