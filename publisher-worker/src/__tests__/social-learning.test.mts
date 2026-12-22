import test from "node:test";
import assert from "node:assert/strict";
import { compareSocialTrials, type SocialTrial } from "../editorial-experiment.ts";
const base: SocialTrial = {brandId:"brand",assetId:"clip",variantId:"a",reelId:"1",publishedAt:"2026-12-01T00:00:00Z",observedAt:"2026-12-04T00:00:00Z",verified:true,format:"TRIAL_REEL",reach:200,viewRate:60};
const b: SocialTrial = {...base,variantId:"b",reelId:"2",viewRate:50};
const now=Date.parse("2026-12-04T01:00:00Z");
test("recommends retesting stronger hook without queue changes",()=>{
 const [r]=compareSocialTrials([base,b],now);
 assert.equal(r.candidate,"a"); assert.equal(r.queueChanges,0);
});
test("missing metrics, early snapshots, small samples and unverified evidence cannot win",()=>{
 for(const patch of [{viewRate:null},{observedAt:"2026-12-03T00:00:00Z"},{reach:99},{verified:false}]){
 assert.equal(compareSocialTrials([base,{...b,...patch}],now)[0].candidate,null);
 }
});
test("close results, duplicate variants and different assets are inconclusive",()=>{
 assert.equal(compareSocialTrials([base,{...b,viewRate:58}],now)[0].candidate,null);
 assert.equal(compareSocialTrials([base,{...b,variantId:"a"}],now)[0].candidate,null);
 assert.ok(compareSocialTrials([base,{...b,assetId:"other"}],now).every(x=>x.candidate===null));
});
test("duplicate provider IDs are excluded",()=>{
 assert.deepEqual(compareSocialTrials([base,{...b,reelId:"1"}],now),[]);
});
