import {ILLUSTRATED_GAZETTE_ID,ILLUSTRATED_GAZETTE_SUBJECT,renderIllustratedGazette} from "./blacklace-gazette-illustrated";
/** Blacklace-only opt-in. The public route never calls Gmail and never exposes a list. */
export const CONSENT_VERSION="blacklace-gazette-consent-v1";
export const NEWSLETTER_ORIGIN="https://benoitlub.github.io";
export const GAZETTE_URL=NEWSLETTER_ORIGIN+"/blacklace-echo/newsletter/";
export const MAIL_NOT_BEFORE=Date.parse("2026-12-31T23:00:00Z");
export const MAX_REQUEST_BYTES=4096;
const sources=new Set(["bnn24","mj","quai","rotas","plateau","loft","boutiques","salon-the","birdy","pepin","direct"]);
const tokenFormat=/^[a-f0-9]{64}$/;
export type ContactClaim={id:string;email:string};
export type RequestInput={id:string;email:string;source:string;consentVersion:string};
export type NewsletterStore={
 request(input:RequestInput):Promise<boolean>;
 claimConfirmation(confirmHash:string,unsubscribeHash:string):Promise<ContactClaim|null>;
 finishConfirmation(id:string,receipt:string|null):Promise<void>;
 confirm(tokenHash:string):Promise<boolean>;
 unsubscribe(tokenHash:string):Promise<boolean>;
 claimIssue(issueId:string,unsubscribeHash:string):Promise<ContactClaim|null>;
 isConfirmed(id:string):Promise<boolean>;
 finishIssue(id:string,issueId:string,receipt:string|null):Promise<void>;
};
export type NewsletterMail={recipientEmail:string;subject:string;body:string;isHtml?:true};
export type NewsletterSender=(mail:NewsletterMail)=>Promise<string|null>;
/** Exact existing Gmail Composio transport, HTML only when the server-rendered edition asks for it. */
export function newsletterGmailArguments(mail:NewsletterMail){
 return {user_id:"me",recipient_email:mail.recipientEmail,subject:mail.subject,body:mail.body,is_html:mail.isHtml===true,...(mail.isHtml===true?{include_signature:false}:{})};
}
export type NewsletterFlags={manage?:string;accepting?:string;delivery?:string;approvedIssue?:string;ownerTest?:string};
export type NewsletterHttpStatus=200|202|400|403|404|409|429|502|503;
export type Result={status:string;http:NewsletterHttpStatus;consentVersion?:string};
export const EDITIONS=Object.freeze({
 "blacklace-gazette-2027-01-01-v1": Object.freeze({
  id:"blacklace-gazette-2027-01-01-v1",
  starts:MAIL_NOT_BEFORE,expires:Date.parse("2027-01-08T23:00:00Z"),
  subject:"La Gazette de Blacklace · Notre rendez-vous musical et nos haltes de lecture",
  body:"Natasha · Faites une pause chez Birdy ou dans le hamac de Noa. Reprenez votre lecture grâce à votre marque-page.\n\nNikolas · Feuch Frequency, tous les jours de 17h30 à 18h00, heure de Paris, sur le Plateau Céleste. Aucun artiste ou public présent n’est annoncé sans vérification.\n\nL’édition du 31/12 est à lire comme une archive, pas un programme à venir. Les rubriques Natasha et Nikolas sont des textes fictionnels éditoriaux, pas des contributions autonomes attestées.\n\nLire la Gazette : "+GAZETTE_URL+"\n\nMise en forme : Publisher. Distribution : Gérard, Blacklace Island."
 }),
 [ILLUSTRATED_GAZETTE_ID]:Object.freeze({
  id:ILLUSTRATED_GAZETTE_ID,starts:MAIL_NOT_BEFORE,expires:Date.parse("2027-01-08T23:00:00Z"),
  subject:ILLUSTRATED_GAZETTE_SUBJECT,format:"html" as const,
 })
});
const typed=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const response=(status:string,http:NewsletterHttpStatus=200):Result=>({status,http});
export function newsletterStatus(flags:NewsletterFlags,now=Date.now()):Result{
 return flags.ownerTest!=="enabled"&&flags.manage==="enabled"&&flags.accepting==="enabled"&&flags.delivery==="enabled"&&now>=MAIL_NOT_BEFORE
  ? {...response("accepting"),consentVersion:CONSENT_VERSION}:response("closed",503);
}
export function normalizeNewsletterRequest(input:unknown):RequestInput|null{
 const data=typed(input);
 if(data.consent!==true||data.consentVersion!==CONSENT_VERSION||typeof data.email!=="string"||data.email.length>254)return null;
 const mail=data.email.trim().toLowerCase();
 if(mail.length>254||!/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(mail)||mail.includes("..")||mail.startsWith(".")||mail.includes(".@"))return null;
 const source=typeof data.source==="string"&&sources.has(data.source)?data.source:"direct";
 return {id:crypto.randomUUID(),email:mail,source,consentVersion:CONSENT_VERSION};
}
export function randomNewsletterToken(){
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function hashNewsletterToken(token:string){
 const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
 return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function newsletterPublicAction(action:string,input:unknown,flags:NewsletterFlags,store:NewsletterStore,now=Date.now()):Promise<Result>{
 // Managing existing subscriptions stays possible while new requests are closed.
 if(flags.manage!=="enabled")return response("unavailable",503);
 try{
  if(action==="request"){
   if(newsletterStatus(flags,now).status!=="accepting")return response("closed",503);
   const request=normalizeNewsletterRequest(input);
   if(!request)return response("invalid-consent",400);
   return await store.request(request)?response("request-accepted",202):response("temporarily-limited",429);
  }
  const token=typed(input).token;
  if(typeof token!=="string"||!tokenFormat.test(token))return response("invalid-token",400);
  const hash=await hashNewsletterToken(token);
  if(action==="confirm")return await store.confirm(hash)?response("confirmed"):response("confirmation-unverified",409);
  if(action==="unsubscribe")return await store.unsubscribe(hash)?response("unsubscribed"):response("unsubscribe-unverified",409);
  return response("unknown-action",404);
 }catch{return response("unavailable",503);}
}
function link(action:string,token:string){return GAZETTE_URL+"#"+action+"="+token;}
const validReceipt=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{5,160}$/.test(v);
export function newsletterDeliveryReady(flags:NewsletterFlags,now=Date.now()){
 return flags.ownerTest!=="enabled"&&flags.manage==="enabled"&&flags.delivery==="enabled"&&now>=MAIL_NOT_BEFORE;
}
export async function newsletterProcessOneConfirmation(flags:NewsletterFlags,store:NewsletterStore,send:NewsletterSender,now=Date.now()):Promise<Result>{
 if(!newsletterDeliveryReady(flags,now))return response("closed",503);
 let claim:ContactClaim|null=null;
 try{
  const confirm=randomNewsletterToken(),unsub=randomNewsletterToken();
  claim=await store.claimConfirmation(await hashNewsletterToken(confirm),await hashNewsletterToken(unsub));
  if(!claim)return response("no-eligible-or-cap");
  const receipt=await send({recipientEmail:claim.email,subject:"Confirmez votre abonnement à la Gazette de Blacklace",body:"Bonjour,\n\nUne demande a été effectuée pour recevoir la Gazette de Blacklace. Si elle vient de vous, confirmez-la dans les 48 heures :\n"+link("confirm",confirm)+"\n\nSans confirmation, aucune Gazette ne vous sera envoyée. Vous pouvez ignorer ce message ou supprimer cette demande ici :\n"+link("unsubscribe",unsub)+"\n\nGérard · Blacklace Island"});
  if(!validReceipt(receipt)){await store.finishConfirmation(claim.id,null);return response("delivery-unknown-no-retry",502);}
  await store.finishConfirmation(claim.id,receipt);
  return response("confirmation-sent");
 }catch{
  // A reserved operation is never retried automatically after uncertainty.
  if(claim)await store.finishConfirmation(claim.id,null).catch(()=>{});
  return response("delivery-unknown-no-retry",502);
 }
}
export function approvedNewsletterEdition(flags:NewsletterFlags,issueId:unknown,now=Date.now()){
 if(!newsletterDeliveryReady(flags,now)||typeof issueId!=="string"||flags.approvedIssue!==issueId||!Object.prototype.hasOwnProperty.call(EDITIONS,issueId))return null;
 const issue=EDITIONS[issueId as keyof typeof EDITIONS];
 return now>=issue.starts&&now<issue.expires?issue:null;
}
/** Public gate exposes only the exact separately approved v2, never subscriber data. */
export function approvedNaturalGazetteIssue(flags:NewsletterFlags,issueId:unknown,now=Date.now()){
 return issueId===ILLUSTRATED_GAZETTE_ID?approvedNewsletterEdition(flags,issueId,now):null;
}
export function newsletterPublicIssueGate(flags:NewsletterFlags,now=Date.now()){
 const issue=approvedNaturalGazetteIssue(flags,ILLUSTRATED_GAZETTE_ID,now);
 return newsletterStatus(flags,now).status==="accepting"&&issue?{issueId:issue.id}:{};
}
export async function newsletterDeliverOne(flags:NewsletterFlags,issueId:unknown,store:NewsletterStore,send:NewsletterSender,now=Date.now(),prepareSend?:()=>Promise<void>):Promise<Result>{
 const issue=approvedNewsletterEdition(flags,issueId,now);
 if(!issue)return response("edition-not-approved-or-expired",409);
 let claim:ContactClaim|null=null;
 try{
  const unsub=randomNewsletterToken();
  claim=await store.claimIssue(issue.id,await hashNewsletterToken(unsub));
  if(!claim)return response("no-eligible-or-cap");
  // No recipient comes from the caller. Re-check the active opt-in immediately before delivery.
  if(!await store.isConfirmed(claim.id))return response("consent-withdrawn");
  if(prepareSend){
   // Provider identity is discovered only after the actual claim; a withdrawal
   // during lookup still prevents the real send.
   await prepareSend();
   if(!approvedNewsletterEdition(flags,issueId,Date.now()))return response("edition-not-approved-or-expired",409);
   if(!await store.isConfirmed(claim.id))return response("consent-withdrawn");
  }
  const receipt=await send(issue.id===ILLUSTRATED_GAZETTE_ID
   ? {recipientEmail:claim.email,subject:issue.subject,body:renderIllustratedGazette(link("unsubscribe",unsub)),isHtml:true}
   : {recipientEmail:claim.email,subject:issue.subject,body:issue.body+"\n\nVous recevez cette Gazette après confirmation de votre abonnement. Désinscription : "+link("unsubscribe",unsub)});
  if(!validReceipt(receipt)){await store.finishIssue(claim.id,issue.id,null);return response("delivery-unknown-no-retry",502);}
  await store.finishIssue(claim.id,issue.id,receipt);
  return response("sent");
 }catch{
  if(claim)await store.finishIssue(claim.id,issue.id,null).catch(()=>{});
  return response("delivery-unknown-no-retry",502);
 }
}
