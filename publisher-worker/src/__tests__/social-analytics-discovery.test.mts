import test from "node:test";
import assert from "node:assert/strict";
import { discoverSocialAnalytics } from "../social-analytics-discovery.ts";
const account=(toolkitSlug:string)=>({toolkitSlug,status:"ACTIVE"});
test("only relevant inventories, Metricool first, candidates not measurements",async()=>{
 const seen:string[]=[];
 const r=await discoverSocialAnalytics({accounts:async()=>[account("canva"),account("facebook"),account("metricool-mcp"),account("elevenlabs")],active:a=>a.status==="ACTIVE",tools:async(t)=>{seen.push(t);return [t]},matches:t=>t});
 assert.deepEqual(seen,["metricool-mcp","facebook"]);assert.equal(r.complete,true);assert.equal(r.matches.length,2);
});
test("authorization failure is not an empty inventory",async()=>{
 const r=await discoverSocialAnalytics({accounts:async()=>{throw Object.assign(new Error("secret"),{status:403})},active:()=>true,tools:async()=>[],matches:()=>null});
 assert.deepEqual(r.failures,[{toolkit:"accounts",reason:"COMPOSIO_AUTHORIZATION_FAILED"}]);assert.equal(r.complete,false);
});
test("single deadline retains partial evidence and skips remaining inventories",async()=>{
 const seen:string[]=[];const keepAlive=setTimeout(()=>{},100);
 try {
 const r=await discoverSocialAnalytics({timeoutMs:20,accounts:async()=>[account("metricool"),account("facebook"),account("instagram")],active:()=>true,tools:async(t)=>{seen.push(t);if(t==="facebook")return new Promise<string[]>(()=>{});return [t]},matches:t=>t});
 assert.deepEqual(seen,["metricool","facebook"]);assert.deepEqual(r.matches,["metricool"]);assert.equal(r.complete,false);assert.equal(r.failures.length,2);assert.ok(r.failures.every(f=>f.reason==="COMPOSIO_TIMEOUT"));
 }finally{clearTimeout(keepAlive)}
});
test("rate limit and partial success stay explicit",async()=>{
 const r=await discoverSocialAnalytics({accounts:async()=>[account("metricool"),account("facebook"),account("instagram")],active:()=>true,tools:async(t)=>{if(t==="facebook")throw Object.assign(new Error(),{status:429});return [t]},matches:t=>t});
 assert.equal(r.complete,false);assert.equal(r.failures[0].reason,"COMPOSIO_RATE_LIMITED");assert.deepEqual(r.matches,["metricool"]);assert.equal(r.failures.length,2);
});
