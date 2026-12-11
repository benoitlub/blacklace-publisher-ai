import test from "node:test";
import assert from "node:assert/strict";
import {experiment,evaluate} from "./editorial-experiment.mjs";
const rows=experiment.variants.map((v,i)=>({variant:v.id,platform:"instagram",postId:String(i),windowHours:72,impressions:500,linkClicks:i+1}));
test("rank comparable observations without causal claims",()=>{const r=evaluate(rows);assert.equal(r.ranked[0].variant,"curiosite");assert.equal(r.replicationRequired,true);assert.equal(r.salesAttributed,false)});
test("reject missing or incomparable observations",()=>{assert.equal(evaluate([]).status,"insufficient-data");assert.equal(evaluate(rows.map((r,i)=>({...r,platform:i?"instagram":"tiktok"}))).status,"insufficient-comparable-data")});
