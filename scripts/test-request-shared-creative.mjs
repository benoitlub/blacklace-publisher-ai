import test from 'node:test';import assert from 'node:assert/strict';import {plan,submit,dispatch} from './request-shared-creative.mjs';
const j={contract:'shared-creative-geometry-v1',id:'example',origin:'sub-rosa',capability:'geometry.sculta',visibility:'private',publicationEnabled:false,maxPaidSpend:0,inputs:[{role:'script',path:'studio/creative-inputs/example/prop.sculta',sha256:'a'.repeat(64)}]};
test('same capability on all model hosts; private free only',()=>{
 for(const origin of ['sub-rosa','poulpe-fiction','blacklace-publisher-ai','metaverse-creator','triangle-studio'])assert.equal(plan({...j,origin}).relative,'studio/creative-jobs/example.json');
 for(const x of [{...j,visibility:'public'},{...j,maxPaidSpend:2},{...j,publicationEnabled:true},{...j,inputs:[{...j.inputs[0],path:'../private.sculta'}]}])assert.throws(()=>plan(x));
});
test('queue does not claim generation; compatibility alias never dispatches',async()=>{
 const calls=[];const mock=async(u,o)=>{calls.push([u,o.method||'GET']);if(u.endsWith('/repos/benoitlub/metaverse-creator'))return Response.json({private:true,full_name:'benoitlub/metaverse-creator',default_branch:'main'});if(u.includes('creative-inputs'))return Response.json({file:'present'});if(u.includes('/dispatches'))return new Response(null,{status:204});if(o.method==='PUT')return Response.json({}, {status:201});return new Response(null,{status:404})};
 const env={METAVERSE_CREATOR_PUSH_TOKEN:'test-only'};
 assert.equal((await submit(j,env,mock)).outputVerified,false);assert.equal(calls.filter(([u])=>u.includes('dispatches')).length,0);
 assert.equal((await dispatch(j,env,mock)).status,'submitted');assert.equal(calls.filter(([u])=>u.includes('dispatches')).length,0);
});
