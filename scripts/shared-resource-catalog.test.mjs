import test from "node:test";
import assert from "node:assert/strict";
import {recommend} from "./shared-resource-catalog.mjs";
test("tested matching resources first; no execution permission",()=>{
 const catalog={version:1,resources:[{id:"a",capabilities:["text"],status:"candidate"},{id:"b",capabilities:["text"],status:"tested"},{id:"c",capabilities:["video"],status:"tested"}]};
 const result=recommend(catalog,["text"]);
 assert.deepEqual(result.map(r=>r.id),["b","a"]);
 assert.ok(result.every(r=>r.advisory && !r.executionAuthorized));
});
