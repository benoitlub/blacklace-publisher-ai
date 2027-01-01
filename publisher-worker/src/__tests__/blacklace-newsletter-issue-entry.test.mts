import test from "node:test";
import assert from "node:assert/strict";
import * as workerModule from "../worker.ts";
import {MAIL_NOT_BEFORE,NEWSLETTER_ORIGIN,CONSENT_VERSION} from "../blacklace-newsletter.ts";
import {ILLUSTRATED_GAZETTE_ID} from "../blacklace-gazette-illustrated.ts";
import {verifyGerardGithubOidc} from "../gerard-github-oidc.ts";
const rawWorker=(workerModule as any).default;
const worker=typeof rawWorker?.fetch==="function"?rawWorker:rawWorker?.default;
const now=MAIL_NOT_BEFORE+1000,base="https://publisher-fixture.invalid";
const active={BLACKLACE_NEWSLETTER_MANAGE:"enabled",BLACKLACE_NEWSLETTER_DELIVERY:"enabled",BLACKLACE_NEWSLETTER_ACCEPTING:"enabled",BLACKLACE_NEWSLETTER_OWNER_TEST:"disabled",DATABASE_URL:"postgresql://fixture:fixture@ep-test.fixture.invalid/gazette_test"};
const ready={...active,BLACKLACE_NEWSLETTER_APPROVED_ISSUE:ILLUSTRATED_GAZETTE_ID};
const b64=(value:Uint8Array)=>Buffer.from(value).toString("base64url");
const json64=(v:unknown)=>b64(new TextEncoder().encode(JSON.stringify(v)));
test("real Worker v2 status and dispatch, signed natural OIDC, empty SQL fixture never invokes Gmail",async()=>{
 const savedNow=Date.now,savedFetch=globalThis.fetch;
 Date.now=()=>now;
 const key=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const jwk={...await crypto.subtle.exportKey("jwk",key.publicKey),kid:"fixture-key",use:"sig"};
 const sign=async(extra:Record<string,unknown>={})=>{
  const claims={iss:"https://token.actions.githubusercontent.com",aud:"blacklace-publisher-gerard-owner-test",repository:"benoitlub/poulpe-fiction",ref:"refs/heads/main",workflow_ref:"benoitlub/poulpe-fiction/.github/workflows/gerard-runtime.yml@refs/heads/main",event_name:"schedule",run_attempt:"1",sub:"repo:benoitlub/poulpe-fiction:ref:refs/heads/main",iat:Math.floor(now/1000)-10,exp:Math.floor(now/1000)+300,...extra};
  const payload=json64({alg:"RS256",kid:"fixture-key"})+"."+json64(claims);
  return payload+"."+b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key.privateKey,new TextEncoder().encode(payload))));
 };
 let sql:string[]=[],jwks=0,unexpected=0,schemaReady=true,eligible=false;
 globalThis.fetch=async (input,init)=>{
  const url=String(input instanceof Request?input.url:input);
  if(url==="https://token.actions.githubusercontent.com/.well-known/jwks"){jwks++;return Response.json({keys:[jwk]});}
  if(url.includes("fixture.invalid")&&url.endsWith("/sql")){
   const body=JSON.parse(String(init?.body));const q=String(body.query);sql.push(q);
   const name=q.includes("to_regclass")?"ready":q.includes("AS eligible")?"eligible":"unexpected";
   if(name==="unexpected"){unexpected++;throw Error("unexpected SQL fixture");}
   const value=name==="ready"?schemaReady:eligible;
   return Response.json({command:"SELECT",rowCount:1,rows:[[value?"t":"f"]],fields:[{name,dataTypeID:16}]});
  }
  unexpected++;throw Error("all non-fixture requests are forbidden");
 };
 try{
  const valid=await sign();
  assert.equal(await verifyGerardGithubOidc(valid,"gazette-issue-send"),true);
  assert.equal(await verifyGerardGithubOidc(await sign({event_name:"push"}),"gazette-issue-send"),false);
  assert.equal(await verifyGerardGithubOidc(await sign({event_name:"workflow_dispatch"}),"gazette-issue-send"),false);
  assert.equal(await verifyGerardGithubOidc(await sign({run_attempt:"2"}),"gazette-issue-send"),false);
  assert.equal(await verifyGerardGithubOidc(await sign({run_attempt:undefined}),"gazette-issue-send"),false);
  assert.equal(await verifyGerardGithubOidc(await sign({workflow_ref:"other"}),"gazette-issue-send"),false);
  // Unrelated existing runtime-send auth is untouched.
  assert.equal(await verifyGerardGithubOidc(await sign({event_name:"push"}),"runtime-send"),true);
  const request=(path:string,env:Record<string,string>,method="GET",input?:unknown,auth=valid)=>worker.fetch(new Request(base+path,{method,headers:{Origin:NEWSLETTER_ORIGIN,Authorization:"Bearer "+auth,...(input?{"Content-Type":"application/json"}:{})},body:input?JSON.stringify(input):undefined}),env,{waitUntil(){}} as any);
  const status="/api/blacklace-newsletter/status",dispatch="/api/gerard/newsletter/dispatch";
  let r=await request(status,active);assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:"accepting",consentVersion:CONSENT_VERSION});
  r=await request(status,ready);assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:"accepting",consentVersion:CONSENT_VERSION,issueId:ILLUSTRATED_GAZETTE_ID});
  schemaReady=false;r=await request(status,ready);assert.equal(r.status,503);schemaReady=true;
  const before=sql.length;
  r=await request(dispatch,active,"POST",{mode:"issue",issueId:ILLUSTRATED_GAZETTE_ID});assert.equal(r.status,409);
  r=await request(dispatch,ready,"POST",{mode:"issue",issueId:"blacklace-gazette-2027-01-01-v1"});assert.equal(r.status,409);
  r=await request(dispatch,ready,"POST",{mode:"issue",issueId:ILLUSTRATED_GAZETTE_ID},await sign({event_name:"workflow_dispatch"}));assert.equal(r.status,401);
  assert.equal(sql.length,before);
  r=await request(dispatch,ready,"POST",{mode:"issue",issueId:ILLUSTRATED_GAZETTE_ID});assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:"no-eligible-or-cap"});
  assert.equal(sql.length,before+2);assert.match(sql.at(-1)!,/SELECT EXISTS/);assert.match(sql.at(-1)!,/blacklace_newsletter_send_quota/);
  assert.ok(jwks>=1);assert.equal(unexpected,0);
 }finally{Date.now=savedNow;globalThis.fetch=savedFetch;}
});
