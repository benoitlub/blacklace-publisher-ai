import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv,hkdfSync } from 'node:crypto';
import { harvestBooks,sealBookHarvest } from './notion-book-harvest.mjs';
const rich=(text)=>({rich_text:[{plain_text:text}]});
const row=(slug,asin,type='Livre')=>({object:'page',last_edited_time:'2026-12-18T19:00:00Z',privateManuscript:'NEVER_EXPORT',
  properties:{Type:{select:{name:type}},Slug:rich(slug),Nom:{title:[{plain_text:'Livre de test'}]},Statut:{select:{name:'Disponible'}},
  'Pitch court':rich('Pitch de catalogue'), 'ASIN broché':rich(asin),'Lien principal':{url:'https://www.amazon.fr/dp/'+asin},Source:{url:'https://notion.so/NEVER_EXPORT'}}});
const now=new Date('2026-12-18T22:00:00Z');
test('one filtered metadata query; no body, other products, publication or mismatched book links',async()=>{
 let calls=0;
 const r=await harvestBooks({apiKey:'fixture',now,fetchImpl:async(url,settings)=>{
  calls++;assert.match(url,/\/databases\/[^/]+\/query$/);
  let filters=JSON.parse(settings.body).filter.and;assert.equal(filters[0].select.equals,'Livre');assert.equal(filters[1].or.length,4);
  return Response.json({results:[row('flute-et-reflute','B0HRVW1KS1'),row('la-grammaire-du-reel','B0HVQ38HNN'),row('ignore-me','B0HVQ38HNN','Application')]});}});
 assert.equal(calls,1);assert.equal(r.books.length,4);assert.equal(r.publishingEnabled,false);
 assert.equal(r.books[0].status,'ready-for-editorial-review');assert.equal(r.books[0].changedWithin48Hours,true);
 assert.equal(r.books[1].destination,null);assert.ok(r.books[1].reasons.includes('DESTINATION_UNVERIFIED'));
 assert.ok(r.books[3].reasons.includes('NO_CATALOGUE_ROW'));assert.ok(!JSON.stringify(r).includes('NEVER_EXPORT'));
 assert.ok(r.books.every(b=>b.publish===false&&b.liveAvailabilityVerified===false));
});
test('failed, incomplete, duplicate, or absent Notion result fails closed',async()=>{
 await assert.rejects(harvestBooks(),/KEY_MISSING/);
 await assert.rejects(harvestBooks({apiKey:'fixture',fetchImpl:async()=>new Response(null,{status:404})}),/HTTP_404/);
 await assert.rejects(harvestBooks({apiKey:'fixture',fetchImpl:async()=>Response.json({results:[],has_more:true})}),/INCOMPLETE/);
 await assert.rejects(harvestBooks({apiKey:'fixture',fetchImpl:async()=>Response.json({results:[row('carrement',''),row('carrement','')]})}),/DUPLICATE/);
});
test('persisted package contains no plaintext and round-trips with the repository binding',()=>{
 const fixture={pitch:'Donnée privée de test',publish:false}; const raw=sealBookHarvest(fixture,'fixture-key');
 assert.equal(raw.subarray(0,5).toString(),'BOOK1');assert.ok(!raw.includes('Donnée privée'));
 const key=Buffer.from(hkdfSync('sha256',Buffer.from('fixture-key'),raw.subarray(5,21),Buffer.from('publisher-gerard-book-harvest-v1'),32));
 const d=createDecipheriv('aes-256-gcm',key,raw.subarray(21,33));d.setAuthTag(raw.subarray(33,49));
 assert.deepEqual(JSON.parse(Buffer.concat([d.update(raw.subarray(49)),d.final()]).toString()),fixture);
});

test('all four verified paperback mappings and approved covers unlock editorial review only',async()=>{
 const rows=[row('flute-et-reflute','B0HRVW1KS1'),row('la-grammaire-du-reel','B0HVQ7Z5BB'),row('les-chroniques-du-feuch','B0HVQ38HNN'),row('carrement','B0HWYRV9C6')];
 const r=await harvestBooks({apiKey:'fixture',now,fetchImpl:async()=>Response.json({results:rows})});
 assert.ok(r.books.every(b=>b.status==='ready-for-editorial-review'&&b.cover&&b.destination&&b.approval==='pending'&&b.publish===false&&b.liveAvailabilityVerified===false));
 assert.equal(new Set(r.books.map(b=>b.cover)).size,4);
 assert.equal(r.publishingEnabled,false);
});

test('new cover references resolve to the checked-in JPEG bytes and hashes',async()=>{
 const {readFile}=await import('node:fs/promises');const {createHash}=await import('node:crypto');
 const cat=JSON.parse(await readFile(new URL('../publisher-worker/src/book-destinations-catalog.json',import.meta.url),'utf8'));
 for(const slug of ['la-grammaire-du-reel','les-chroniques-du-feuch','carrement']){
  const cover=cat.references.find(x=>x.id===slug).media.cover;
  const path='public/media/books/'+slug+'/official-cover.jpg';
  assert.equal(cover.url,'https://raw.githubusercontent.com/benoitlub/blacklace-publisher-ai/main/'+path);
  const bytes=await readFile(new URL('../'+path,import.meta.url));assert.equal(bytes.subarray(0,2).toString('hex'),'ffd8');assert.equal(bytes.length,cover.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),cover.sha256);
 }
});
