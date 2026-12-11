import test from "node:test";
import assert from "node:assert/strict";
import {ingest} from "./shared-resource-feedback.mjs";
const catalog={version:1,resources:[{id:"qwen",capabilities:["json.generate"]}]};
const journal={version:1,receipts:[]};
const receipt={version:1,resourceId:"qwen",capability:"json.generate",status:"completed",mode:"isolated-catalog-pilot",published:false,catalogSha256:"a".repeat(64),createdAt:"2026-12-11T00:00:00Z",result:{seconds:3,output:{angle:"test"}}};
const url="https://github.com/benoitlub/poulpe-fiction/actions/runs/123";
test("record reported evidence once without automatic verification",()=>{
 const next=ingest(catalog,journal,receipt,url);
 assert.equal(next.receipts.length,1);
 assert.equal(next.receipts[0].verification,"reported-not-independently-verified");
 assert.deepEqual(ingest(catalog,next,receipt,url),next);
});
test("reject unknown resource and truncated output",()=>{
 assert.throws(()=>ingest(catalog,journal,{...receipt,resourceId:"unknown"},url));
 assert.throws(()=>ingest(catalog,journal,{...receipt,result:{...receipt.result,finish_reason:"length"}},url));
});
