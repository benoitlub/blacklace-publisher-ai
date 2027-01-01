import {CONSENT_VERSION,MAIL_NOT_BEFORE,randomNewsletterToken,hashNewsletterToken,type NewsletterFlags,type NewsletterSender,type Result} from "./blacklace-newsletter";

// Matches the existing Google-verified Poulpe owner allowlist; tested against
// its exact SHA-256. No free recipient input, no addresses persisted in this table.
export const OWNER_TEST_EMAIL="benoitlubert@gmail.com";
export const OWNER_TEST_ID="blacklace-gazette-owner-test-v1";
export const OWNER_TEST_ORIGIN="https://blacklace-publisher-worker.benoitlubert.workers.dev";
export const OWNER_TEST_PAGE=OWNER_TEST_ORIGIN+"/api/blacklace-newsletter/owner-test";
export const OWNER_TEST_APPROVAL="SEND_ONE_OWNER_TEST_ONLY";
const tokenFormat=/^[a-f0-9]{64}$/;
export type OwnerTestStore={
 claim(confirmHash:string,unsubscribeHash:string):Promise<boolean>;
 finish(receipt:string|null):Promise<void>;
 confirm(tokenHash:string):Promise<boolean>;
 withdraw(tokenHash:string):Promise<boolean>;
 status():Promise<string|null>;
};
export function ownerTestReady(flags:NewsletterFlags,now=Date.now()){
 return flags.ownerTest==="enabled"&&flags.manage!=="enabled"&&flags.accepting!=="enabled"&&flags.delivery!=="enabled"&&!flags.approvedIssue&&now>=MAIL_NOT_BEFORE;
}
export function ownerTestApproval(input:unknown):boolean{
 if(!input||typeof input!=="object"||Array.isArray(input))return false;
 const a=input as Record<string,unknown>;
 return Object.keys(a).length===3&&a.consent===true&&a.consentVersion===CONSENT_VERSION&&a.confirm===OWNER_TEST_APPROVAL;
}
const response=(status:string,http:Result["http"]=200):Result=>({status,http});
export async function runOwnerTest(flags:NewsletterFlags,verifiedOwner:boolean,input:unknown,store:OwnerTestStore,send:NewsletterSender,now=Date.now()):Promise<Result>{
 if(!ownerTestReady(flags,now))return response("owner-test-closed",503);
 if(!verifiedOwner)return response("owner-test-forbidden",403);
 if(!ownerTestApproval(input))return response("owner-test-approval-required",400);
 let reserved=false;
 try{
  const c=randomNewsletterToken(),u=randomNewsletterToken();
  reserved=await store.claim(await hashNewsletterToken(c),await hashNewsletterToken(u));
  if(!reserved)return response("owner-test-already-reserved",409);
  const receipt=await send({
    recipientEmail:OWNER_TEST_EMAIL,
    subject:"[TEST PROPRIÉTAIRE UNIQUEMENT] Gazette de Blacklace",
    body:"Bonjour Benoît,\n\nCe message unique vérifie uniquement le circuit privé de confirmation de la Gazette. Il ne vous inscrit pas à la liste réelle et aucune édition n'est envoyée.\n\nConfirmer le test dans les 48 heures : "+OWNER_TEST_PAGE+"#confirm="+c+"\n\nRetirer le test et supprimer ses jetons : "+OWNER_TEST_PAGE+"#unsubscribe="+u+"\n\nGérard · Blacklace Island"
  });
  const verified=typeof receipt==="string"&&/^[a-zA-Z0-9_-]{5,160}$/.test(receipt);
  await store.finish(verified?receipt:null);
  return verified?response("owner-test-confirmation-sent"):response("owner-test-unknown-no-retry",502);
 }catch{
  if(reserved)await store.finish(null).catch(()=>{});
  return response("owner-test-unknown-no-retry",502);
 }
}
export async function ownerTestTokenAction(flags:NewsletterFlags,action:string,input:unknown,store:OwnerTestStore,now=Date.now()):Promise<Result>{
 if(!ownerTestReady(flags,now))return response("owner-test-closed",503);
 const token=input&&typeof input==="object"&&!Array.isArray(input)&&(input as Record<string,unknown>).token;
 if(typeof token!=="string"||!tokenFormat.test(token))return response("owner-test-invalid-token",400);
 try{
  const hash=await hashNewsletterToken(token);
  if(action==="confirm")return await store.confirm(hash)?response("owner-test-confirmed"):response("owner-test-confirmation-unverified",409);
  if(action==="unsubscribe")return await store.withdraw(hash)?response("owner-test-withdrawn"):response("owner-test-withdrawal-unverified",409);
  return response("owner-test-invalid-action",404);
 }catch{return response("owner-test-unavailable",503);}
}
// Self-contained same-origin page: no signup form, no third-party content,
// no automatic token action. A scanner GET cannot mutate anything.
export const ownerTestPageHtml=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Gazette · Test propriétaire uniquement</title><style>:root{color-scheme:dark;font:16px/1.6 system-ui,sans-serif;background:#061719;color:#f8eed3}main{max-width:620px;margin:10vh auto;padding:24px}h1{color:#e5c779;font-family:Georgia,serif}button{font:inherit;background:#e5c779;color:#162721;border:0;border-radius:10px;padding:12px 18px;font-weight:bold;min-height:44px}[hidden]{display:none!important}</style></head>
<body><main><p>BLACKLACE · CONTRÔLE PRIVÉ</p><h1>Test propriétaire uniquement</h1><p>Ce contrôle ne vous inscrit pas à la vraie Gazette. Aucune édition ni autre destinataire ne font partie du test.</p><p id="status" role="status" aria-live="polite">Lien de test non valide.</p><button id="action" type="button" hidden></button></main><script>
"use strict";
const status=document.getElementById("status"),button=document.getElementById("action");
let revision=0;
function loadToken(){
 const current=++revision,params=new URLSearchParams(location.hash.slice(1)),mode=params.has("confirm")?"confirm":params.has("unsubscribe")?"unsubscribe":"",token=mode?params.get(mode):null;
 if(location.hash)history.replaceState(null,"",location.pathname);
 button.onclick=null;button.hidden=true;button.disabled=false;status.textContent="Lien de test non valide.";
 if(!token||!/^[a-f0-9]{64}$/.test(token))return;
 status.textContent=mode==="confirm"?"Confirmez uniquement ce contrôle propriétaire, pas un abonnement.":"Retirez ce contrôle et supprimez ses jetons.";
 button.hidden=false;button.textContent=mode==="confirm"?"Confirmer le test":"Retirer le test";
 button.onclick=async()=>{
  button.disabled=true;
  try{
   const r=await fetch(location.pathname+"/"+mode,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token}),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
   const p=await r.json();if(!r.ok||p.status!==(mode==="confirm"?"owner-test-confirmed":"owner-test-withdrawn"))throw Error("unverified");
   if(current!==revision)return;
   status.textContent=mode==="confirm"?"Test confirmé. Aucun abonnement réel n’a été créé.":"Test retiré, jetons supprimés. Aucune liste réelle modifiée.";button.hidden=true;
  }catch{if(current!==revision)return;status.textContent="Le résultat du test n’a pas pu être vérifié. Aucun nouvel envoi n’est demandé.";button.disabled=false;}
 };
}
window.addEventListener("hashchange",loadToken);loadToken();
</script></body></html>`;
