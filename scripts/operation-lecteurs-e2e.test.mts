/** The actual three repositories; every external provider and SQL response is simulated. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import workerModule from '../publisher-worker/src/worker.ts';
import {catalogBook} from '../publisher-worker/src/book-catalog.ts';

test('Notion catalogue -> Publisher -> Gerard -> Octopus -> Buffer preview; zero provider mutations',async t=>{
 if(!process.env.OCTOPUS_APP_PATH||!process.env.GERARD_BOOK_CLIENT_PATH)throw Error('Provide the reviewed Octopus build and Poulpe book client paths; no substituted engine');
 const {app:octopus}=await import(pathToFileURL(process.env.OCTOPUS_APP_PATH).href);
 const gerard=await import(pathToFileURL(process.env.GERARD_BOOK_CLIENT_PATH).href);
 const fallback=await import(new URL('./gerard-reviewed-book-fallback.mjs',pathToFileURL(process.env.GERARD_BOOK_CLIENT_PATH)).href);
 const campaign=await import(new URL('./gerard-book-campaign.mjs',pathToFileURL(process.env.GERARD_BOOK_CLIENT_PATH)).href);
 const worker='fetch' in workerModule?workerModule:workerModule.default;
 const book=catalogBook('terra')!;
 const env={DATABASE_URL:'postgresql://simulation:simulation@simulation.invalid/simulation',BUFFER_API_KEY:'simulated-buffer-key',BUFFER_DRAFT_WRITE_TOKEN:'simulated-buffer-token',NOTION_API_KEY:'simulated-notion-key'};
 const saved={DATABASE_URL:process.env.DATABASE_URL,PUBLISHER_URL:process.env.PUBLISHER_URL,BUFFER_DRAFT_WRITE_TOKEN:process.env.BUFFER_DRAFT_WRITE_TOKEN};
 process.env.DATABASE_URL=env.DATABASE_URL;process.env.PUBLISHER_URL='https://publisher.test';process.env.BUFFER_DRAFT_WRITE_TOKEN=env.BUFFER_DRAFT_WRITE_TOKEN;
 t.after(()=>{for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
 let adapter:any,candidate:any;const trace:string[]=[];let providerReads=0;let mutations=0;
 const sqlResponse=(rows:any[])=>{const keys=rows.length?Object.keys(rows[0]):[];return Response.json({fields:keys.map(name=>({name,dataTypeID:25})),rows:rows.map(row=>keys.map(key=>row[key])),rowCount:rows.length});};
 t.mock.method(globalThis,'fetch',async(input:any,init:any)=>{
  const req=input instanceof Request?input:new Request(input,init);const url=new URL(req.url);
  if(url.origin==='https://publisher.test'){trace.push('publisher:'+url.pathname);return worker.fetch(req,env);}
  if(url.origin==='https://octopus.test'){trace.push('octopus:'+url.pathname);return octopus.fetch(req);}
  if(url.origin==='https://adapter.test'){trace.push('publisher-node-adapter');return Response.json(await adapter.executePublisherAdapter(await req.json()));}
  if(url.origin==='https://api.notion.com'){
   trace.push('notion-read');assert.equal(req.headers.get('Authorization'),'Bearer simulated-notion-key');
   if(url.pathname.includes('/pages/'))return Response.json({id:book.source.pageId,last_edited_time:'2026-11-30T12:00:00Z',properties:{'Pitch court':{rich_text:[{plain_text:book.summary}]},'À mettre en avant':{type:'checkbox',checkbox:true}}});
   return Response.json({results:[{type:'paragraph',paragraph:{rich_text:[{plain_text:book.summary}]}}]});
  }
  if(url.href==='https://api.invalid/sql'){
   const {query}=await req.json() as any;
   if(/CREATE (TABLE|INDEX)/.test(query)){trace.push('simulated-schema-check');return sqlResponse([]);}
   assert.doesNotMatch(query,/INSERT|UPDATE|DELETE/,'preview must not claim or change a publication reservation');
   if(/SELECT \* FROM garden_harvests/.test(query))return sqlResponse([{id:candidate.harvestId,seed_id:'terra',parcel_id:'author-books',title:'TERRA',content:candidate.copy.text,url:candidate.media.url,type:'social',status:'ready'}]);
   if(/SELECT fingerprint,status,post_id/.test(query))return sqlResponse([]);
   throw Error('Unplanned SQL in simulation: '+query);
  }
  if(url.href===book.media.cover!.url){trace.push('official-cover-read');return new Response(new Uint8Array([255,216,255,224,0,16]),{headers:{'Content-Type':'image/jpeg'}});}
  if(url.origin==='https://api.buffer.com'){
   const {query}=await req.json() as any;
   if(/mutation|createPost|editPost|deletePost/.test(query)){mutations++;throw Error('Publication mutation forbidden in dry run');}
   providerReads++;trace.push('buffer-channel-read');return Response.json({data:{channel:{id:'6ac8c8226a5c39ccb65fdbf6',service:'instagram',isDisconnected:false,isLocked:false,isQueuePaused:false}}});
  }
  throw Error('Real/unplanned network forbidden: '+url.origin+url.pathname);
 });
 const read=await (await fetch('https://publisher.test/api/social/books/catalog/terra')).json() as any;
 assert.equal(read.source.kind,'publisher-notion-integration');assert.equal(read.source.integrationVerified,true);
 candidate=await fallback.prepareReviewedBook([],{catalogue:{references:[read.book]},publisherUrl:'https://publisher.test'});
 assert.ok(candidate);assert.equal(candidate.delivery.publishingEnabled,false);
 adapter=await import('../artifacts/api-server/src/publisher/octopus-adapter.ts');
 await octopus.request('/adapters/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'publisher',name:'Publisher',capabilities:['social.publish'],executeUrl:'https://adapter.test/execute'})});
 const result=await gerard.submitBufferPublication(candidate,{execute:false,octopusUrl:'https://octopus.test'});
 assert.equal(result.bufferHandoff.status,'ready-to-schedule',JSON.stringify(result));assert.equal(result.bufferHandoff.scheduled,false);assert.equal(providerReads,1);assert.equal(mutations,0);
 const before=trace.length;
 const veto=await gerard.submitBufferPublication(candidate,{execute:true,rotationState:{excludedSeedIds:[]},octopusUrl:'https://octopus.test'});
 assert.equal(veto.bufferHandoff.reason,'HUMAN_PUBLICATION_VETO');assert.equal(trace.length,before);
 const live=gerard.bufferMission(candidate,{execute:true});
 const blocked=await (await octopus.request('/mission',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(live)})).json() as any;
 assert.equal(blocked.output.reason,'HUMAN_PUBLICATION_VETO');assert.equal(trace.length,before);
 const pilot=campaign.prepareBookPilot();
 const proof={contract:'operation-lecteurs-e2e-proof-v1',simulation:true,realExternalCalls:0,publicationMutations:mutations,paidGenerationCalls:0,
   actualRepositories:['poulpe-fiction','blacklace-publisher-ai','octopus-engine'],previewStatus:result.bufferHandoff.status,scheduled:false,published:false,
   vetoVerified:true,providerReads,trace,pilotBlockers:pilot.posts.map((post:any)=>({contentId:post.contentId,blockers:post.blockers}))};
 if(process.env.LECTEURS_PROOF_PATH)await writeFile(process.env.LECTEURS_PROOF_PATH,JSON.stringify(proof,null,2)+'\n');
 console.log(JSON.stringify(proof));
});
