import test from 'node:test';
import assert from 'node:assert/strict';
import {bookCatalog,catalogBook,bookIssues,readPublisherBook} from '../book-catalog.ts';
import workerModule from '../worker.ts';
import {executeBufferBookPost} from '../buffer-book-post.ts';
import {forwardMetricoolPublication} from '../../../artifacts/api-server/src/publisher/metricool-forward.ts';
const book=catalogBook('flute-et-reflute')!;
test('HTTP 200 on an empty Notion page proves access, not approved editorial metadata',async()=>{
 const result=await readPublisherBook(book,'fixture',{fetchImpl:async(url:any)=>String(url).includes('/pages/')?Response.json({id:book.source.pageId,properties:{}}):Response.json({results:[]})});
 assert.equal(result.source.integrationVerified,true);assert.equal(result.book.editorial.approved,false);
 assert.ok(result.issues.includes('NOTION_EDITORIAL_METADATA_INCOMPLETE'));
});
test('book selection excludes a missing cover before all image generation and leaves other activities available',async t=>{
 const unready=catalogBook('neverland-ltd-1')!;
 const worker='fetch' in workerModule?workerModule:workerModule.default;
 let unexpected=0;
 t.mock.method(globalThis,'fetch',async(input:any,init:any)=>{
  const req=input instanceof Request?input:new Request(input,init);
  if(req.url!=='https://api.invalid/sql'){unexpected++;throw Error('No external image provider may be called for a book');}
  const {query}=await req.json() as any;
  if(/CREATE (TABLE|INDEX)/.test(query))return Response.json({fields:[],rows:[],rowCount:0});
  if(/SELECT/.test(query)){
   const row={id:'fixture-book-source',seed_id:unready.seedId,parcel_id:'author-books',title:unready.title,content:'Accroche centrale: '+unready.summary,type:'social',status:'ready',created_at:'2026-11-30T12:00:00Z',url:null,download_url:null};
   return Response.json({fields:Object.keys(row).map(name=>({name,dataTypeID:25})),rows:[Object.values(row)],rowCount:1});
  }
  throw Error('Unexpected SQL');
 });
 const response=await worker.fetch(new Request('https://publisher.test/api/social/bridge/next'),{DATABASE_URL:'postgresql://simulation:simulation@simulation.invalid/simulation'} as never);
 const body=await response.json() as any;assert.equal(body.status,'empty',JSON.stringify(body));
 assert.ok(body.blockedBooks.some((entry:any)=>entry.seedId===unready.seedId&&entry.issues.includes('APPROVED_MEDIA_REQUIRED')));
 assert.equal(unexpected,0);
});
test('eleven requested books are data records; Crotte stays outside the campaign and editorial decisions remain active',()=>{
 assert.equal(bookCatalog.references.filter(b=>b.inScope).length,11);
 assert.equal(bookCatalog.references.filter(b=>bookIssues(b).length===0).length,6);
 assert.equal(catalogBook('kiff-et-molla')?.id,'kif-et-molla');
 for(const id of ['kif-et-molla','vacances-interdites']) {
  const book=catalogBook(id)!;const issues=bookIssues(book);
  assert.equal(book.availability.status,'available');assert.equal(book.editorial.allowPromotion,true);
  assert.ok(!issues.includes('AVAILABILITY_UNCONFIRMED'));assert.ok(!issues.includes('OWNER_VETO_OR_REVIEW_REQUIRED'));
  assert.ok(issues.includes('APPROVED_MEDIA_REQUIRED'));
  const revised=structuredClone(book);revised.availability.status='in-revision';
  assert.ok(bookIssues(revised).includes('AVAILABILITY_UNCONFIRMED'));
  const withdrawn=structuredClone(book);withdrawn.editorial.allowPromotion=false;
  assert.ok(bookIssues(withdrawn).includes('OWNER_VETO_OR_REVIEW_REQUIRED'));
 }
 assert.ok(bookIssues(catalogBook('vacances-interdites')).includes('DESTINATION_UNVERIFIED'));
 assert.ok(bookIssues(catalogBook('crotte-de-nez-magique')).includes('BOOK_OUTSIDE_CAMPAIGN'));
 assert.ok(!bookIssues(book).includes('DESTINATION_UNVERIFIED'));
 assert.equal(book.asin,'B0HRVW1KS1');
 assert.ok(!bookIssues(book).includes('AVAILABILITY_UNCONFIRMED'));
 assert.equal(book.availability.source,'amazon-fr-paperback-offer');
});
test('Publisher reads the exact approved hook with its own integration, including nested blocks',async()=>{
 const calls:string[]=[];
 const result=await readPublisherBook(book,'fixture-key',{fetchImpl:async(url:any,init:any)=>{
  calls.push(String(url));assert.equal(init.headers.Authorization,'Bearer fixture-key');
  if(String(url).includes('/pages/'))return Response.json({id:book.source.pageId,last_edited_time:'2026-11-30T12:00:00Z',properties:{}});
  if(String(url).includes('/children?page_size=100')&&String(url).includes(book.source.pageId))return Response.json({results:[{id:'nested',type:'heading_2',has_children:true,heading_2:{rich_text:[]}}]});
  return Response.json({results:[{type:'paragraph',paragraph:{rich_text:[{plain_text:book.hook+"\n"+book.summary}]}}]});
 }});
 assert.equal(result.source.integrationVerified,true);assert.equal(result.source.hookFound,true);assert.equal(calls.length,3);
 assert.equal(result.book.verifiedMapping,true,'the documented ASIN stays verified');
 assert.deepEqual(result.book.availability,book.availability,'reading approved copy does not certify or change store availability');
});
test('Notion outage/429 has no retry storm and fallback states source age and lack of live verification',async()=>{
 let calls=0;
 const result=await readPublisherBook(book,'fixture-key',{fetchImpl:async()=>{calls++;return new Response(null,{status:429,headers:{'Retry-After':'120'}});}});
 assert.equal(calls,1);assert.equal(result.source.integrationVerified,false);assert.equal(result.source.stale,true);assert.match(result.source.reason!,/RATE_LIMITED_RETRY_AFTER_120/);
 assert.equal((await readPublisherBook(book,undefined)).source.reason,'NOTION_API_KEY_MISSING');
 for(const status of [403,404]) {
  let deniedCalls=0;
  const denied=await readPublisherBook(book,'fixture-key',{fetchImpl:async()=>{deniedCalls++;return new Response(null,{status});}});
  assert.equal(deniedCalls,1);assert.equal(denied.source.integrationVerified,false);assert.equal(denied.source.stale,true);
  assert.equal(denied.source.reason,`NOTION_HTTP_${status}`);
 }
});
test('unfeatured books retain promotion policy; revised content cannot inherit local approval',async()=>{
 const terra=catalogBook('terra')!;
 const result=await readPublisherBook(terra,'fixture',{fetchImpl:async(url:any)=>String(url).includes('/pages/')?Response.json({id:terra.source.pageId,properties:{'À mettre en avant':{type:'checkbox',checkbox:false},'Pitch court':{rich_text:[{plain_text:'Changed unreviewed content'}]}}}):Response.json({results:[]})});
 assert.equal(result.book.editorial.allowPromotion,true);assert.equal(result.book.editorial.approved,false);assert.ok(result.issues.includes('EDITORIAL_SNAPSHOT_CHANGED'));
});
test('human veto stops every social HTTP mutation route before credentials, database or provider calls',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('must not fetch');});
 const worker='fetch' in workerModule?workerModule:workerModule.default;
 for(const path of ['/api/social/publication/finalize','/api/social/transports/buffer/book-draft','/api/social/transports/buffer/book-draft/queue-existing-gerard']){
  const response=await worker.fetch(new Request('https://publisher.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({humanVeto:true,dryRun:false})}),{} as never);
  assert.equal(response.status,409);assert.equal((await response.json() as any).reason,'HUMAN_PUBLICATION_VETO');
 }
 assert.equal(calls,0);
});
test('Node forwarding and Buffer executor both honor the veto independently',async()=>{
 const fail=async()=>{throw Error('must not call any dependency');};
 const node=await forwardMetricoolPublication({humanVeto:true,dryRun:false},{workerUrl:'https://publisher.test',token:'fixture',fetchImpl:fail});assert.equal(node.reason,'HUMAN_PUBLICATION_VETO');
 const buffer=await executeBufferBookPost({humanVeto:true,harvestId:'fixture',text:'Book',mediaUrl:'https://media.test/cover.jpg',channelId:'fixture',publish:true,dryRun:false},{request:fail,load:fail,claim:fail,transition:fail,verifyMedia:fail});assert.equal(buffer.reason,'HUMAN_PUBLICATION_VETO');
});

test('three added paperbacks have distinct, exact destination and approved recto; unreviewed wording is still refused',()=>{
 for(const [id,asin] of [["la-grammaire-du-reel","B0HVQ7Z5BB"],["les-chroniques-du-feuch","B0HVQ38HNN"],["carrement","B0HWYRV9C6"]]){
  const book=catalogBook(id)!;assert.equal(book.asin,asin);assert.equal(book.url,'https://www.amazon.fr/dp/'+asin);assert.equal(book.media.cover?.approved,true);assert.equal(bookIssues(book).length,0);assert.ok(bookIssues(book,'instagram','Unreviewed copy '+book.url).includes('UNREVIEWED_COPY'));assert.equal(book.availability.independentlyVerified,false);
 }
});
