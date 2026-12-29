import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';import {fetchResult} from './fetch-shared-creative.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('read-only immutable branch return, verified real file bytes',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'creative-return-'));
 try{
 const b=Buffer.alloc(20);b.write('glTF');b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);
 const r=Buffer.from(JSON.stringify({contract:'shared-creative-geometry-v1',id:'probe',visibility:'private',publicationEnabled:false,maxPaidSpend:0,outputVerified:true,files:[{file:'object.glb',size:b.length,sha256:hash(b)}]}));
 const d=Buffer.from(JSON.stringify({contract:'private-creative-return-v1',id:'probe',visibility:'private',publicationEnabled:false,receiptSha256:hash(r)}));
 const mock=async(u)=>u.endsWith('/repos/benoitlub/metaverse-creator')?Response.json({full_name:'benoitlub/metaverse-creator',private:true}):new Response(u.includes('delivery.json')?d:u.includes('receipt.json')?r:b);
 const got=await fetchResult('probe',path.join(root,'out'),{METAVERSE_CREATOR_PUSH_TOKEN:'test-only'},mock);
 assert.equal(got.outputVerified,true);assert.deepEqual(await readFile(path.join(root,'out','object.glb')),b);
 const bad=async u=>u.includes('object.glb')?new Response(Buffer.from('bad')):mock(u);
 await assert.rejects(fetchResult('probe',path.join(root,'bad'),{METAVERSE_CREATOR_PUSH_TOKEN:'test-only'},bad));
 }finally{await rm(root,{recursive:true,force:true})}
});
