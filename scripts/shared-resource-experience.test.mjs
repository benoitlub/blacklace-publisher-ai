import test from "node:test";
import assert from "node:assert/strict";
import {recommend} from "./shared-resource-catalog.mjs";
test("matched evidence ranks a tested resource without authorizing execution",()=>{
 const catalog={version:1,resources:["a","b"].map(id=>({id,status:"tested",capabilities:["json.generate"]}))};
 const receipt={resourceId:"b",capability:"json.generate",verification:"successful-run-and-catalog-matched",status:"reported-success",seconds:23,provenance:"run1"};
 const result=recommend(catalog,["json.generate"],{receipts:[receipt,receipt]});
 assert.equal(result[0].id,"b");assert.equal(result[0].experience.successfulRuns,1);assert.equal(result[0].executionAuthorized,false);assert.equal(result[0].experience.qualityEvaluated,false);
 assert.equal(recommend(catalog,["json.generate"],{receipts:[{...receipt,verification:"reported-not-independently-verified"}]})[0].id,"a");
});
