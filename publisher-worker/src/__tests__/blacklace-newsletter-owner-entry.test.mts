import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import * as workerModule from "../worker.ts";
// tsx loads this Worker TS entry through CJS interop in the current package.
const rawWorker=(workerModule as any).default;
const worker=typeof rawWorker?.fetch==="function"?rawWorker:rawWorker?.default;
assert.equal(typeof worker?.fetch,"function","real Worker fetch export available");
import {CONSENT_VERSION,MAIL_NOT_BEFORE,NEWSLETTER_ORIGIN} from "../blacklace-newsletter.ts";
import {OWNER_TEST_APPROVAL,OWNER_TEST_ORIGIN,OWNER_TEST_PAGE} from "../blacklace-newsletter-owner-test.ts";
const now=MAIL_NOT_BEFORE+1000,flags={BLACKLACE_NEWSLETTER_OWNER_TEST:"enabled"};
const approval={consent:true,consentVersion:CONSENT_VERSION,confirm:OWNER_TEST_APPROVAL};
test("real Worker HTTP entry points: closed defaults, isolated owner-only guard, no production requests or external calls",async()=>{
 const previous=Date.now,fetchBefore=globalThis.fetch,external:string[]=[];
 Date.now=()=>now;globalThis.fetch=async (input)=>{external.push(String(input));throw Error("external request forbidden in test");};
 try{
  const request=(path:string,env:Record<string,string>,method="GET",origin=NEWSLETTER_ORIGIN,body?:unknown,auth?:string)=>worker.fetch(new Request(OWNER_TEST_ORIGIN+path,{method,headers:{Origin:origin,...(body?{"Content-Type":"application/json"}:{}),...(auth?{Authorization:"Bearer "+auth}:{})},body:body?JSON.stringify(body):undefined}),env,{waitUntil(){}} as any);
  assert.equal((await request("/api/blacklace-newsletter/owner-test",{})).status,503);
  assert.equal((await request("/api/gerard/newsletter/owner-test",{},"POST",NEWSLETTER_ORIGIN,approval)).status,503);
  assert.equal((await request("/api/blacklace-newsletter/status",flags)).status,503);
  assert.equal((await request("/api/blacklace-newsletter/request",flags,"POST",NEWSLETTER_ORIGIN,{email:"other@example.invalid",consent:true,consentVersion:CONSENT_VERSION})).status,503);
  assert.equal((await request("/api/gerard/newsletter/dispatch",flags,"POST",NEWSLETTER_ORIGIN,{mode:"issue",issueId:"blacklace-gazette-2027-01-01-v1"})).status,503);
  assert.equal((await request("/api/gerard/newsletter/owner-test",flags,"POST",NEWSLETTER_ORIGIN,approval,"invalid")).status,403);
  assert.equal((await request("/api/gerard/newsletter/owner-test",flags,"POST",NEWSLETTER_ORIGIN,{...approval,email:"other@example.invalid"},"invalid")).status,400);
  assert.equal((await request("/api/blacklace-newsletter/owner-test/confirm",flags,"POST",NEWSLETTER_ORIGIN,{token:"a".repeat(64)})).status,403);
  assert.equal((await request("/api/blacklace-newsletter/owner-test",{...flags,BLACKLACE_NEWSLETTER_MANAGE:"enabled"})).status,503);
  const page=await request("/api/blacklace-newsletter/owner-test",flags);
  assert.equal(page.status,200);assert.equal(page.headers.get("Cache-Control"),"no-store");assert.match(page.headers.get("Referrer-Policy")??"",/no-referrer/);
  const html=await page.text();assert.match(html,/Test propriétaire uniquement/);assert.doesNotMatch(html,/<form/);
  // Execute the actual page script with a minimal DOM and local response fixture:
  // fragment disappears, no fetch until click, no real-subscription claim.
  const source=/<script>([\s\S]+)<\/script>/.exec(html)?.[1];assert.ok(source);
  const status={textContent:""},button={textContent:"",hidden:true,disabled:false,onclick:null as null|(()=>Promise<void>)};
  const calls:unknown[]=[];let hashchange:(()=>void)|undefined;const location={hash:"#confirm="+"a".repeat(64),pathname:"/api/blacklace-newsletter/owner-test"};
  vm.runInNewContext(source,{URLSearchParams,location,history:{replaceState(){location.hash="";}},window:{addEventListener(event:string,fn:()=>void){assert.equal(event,"hashchange");hashchange=fn;}},document:{getElementById(id:string){return id==="status"?status:button;}},fetch:async(...args:unknown[])=>{calls.push(args);return {ok:true,json:async()=>({status:String(args[0]).endsWith("/confirm")?"owner-test-confirmed":"owner-test-withdrawn"})};}});
  assert.equal(location.hash,"");assert.equal(button.hidden,false);assert.equal(calls.length,0);
  assert.ok(button.onclick);await button.onclick();assert.equal(calls.length,1);assert.match(status.textContent,/Aucun abonnement réel/);
  // Reopen the withdrawal link in the same tab: hash-only navigation must not auto-submit or be lost.
  assert.ok(hashchange);location.hash="#unsubscribe="+"b".repeat(64);hashchange();assert.equal(calls.length,1);assert.equal(location.hash,"");assert.ok(button.onclick);await button.onclick();assert.equal(calls.length,2);assert.match(status.textContent,/Aucune liste réelle modifiée/);
  assert.deepEqual(external,[]);
 }finally{Date.now=previous;globalThis.fetch=fetchBefore;}
});
