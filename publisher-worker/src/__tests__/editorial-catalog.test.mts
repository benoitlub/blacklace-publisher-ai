import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEditorialPage,readEditorialCatalogue,rankEditorialReferences,editorialProposal,expandedBookCatalogue,editorialResolution} from '../editorial-catalog.ts';
const page=(id:string,type='Livre',featured=false)=>({id,properties:{Nom:{title:[{plain_text:id}]},Slug:{rich_text:[{plain_text:id}]},Type:{select:{name:type}},Statut:{select:{name:'Disponible'}},'À mettre en avant':{checkbox:featured}}});
test('all pages and categories are discovered without a title whitelist or feature filter',async()=>{
 let calls=0;
 const result=await readEditorialCatalogue('fixture','fixture',async(_url,init)=>{
  const body=JSON.parse(String(init?.body));calls++;
  if(calls===1){assert.equal(body.start_cursor,undefined);return Response.json({results:[page('new-game','Jeu & expérience'),page('new-book')],has_more:true,next_cursor:'next'});}
  assert.equal(body.start_cursor,'next');return Response.json({results:[page('new-category','Autre',true)],has_more:false});
 });
 assert.equal(calls,2);assert.equal(result.source.integrationVerified,true);assert.equal(result.references.length,3);
 assert.equal(result.references[0].id,'new-category');
 assert.equal(rankEditorialReferences(result.references,{'new-category':9})[0].id,'new-book');
 assert.equal(editorialProposal(result.references[0]).publishingEnabled,false);
 const books=expandedBookCatalogue(result.references);
 assert.equal(books.references.find(b=>b.id==='new-book')?.editorial.approved,false);
});
test('outage is explicitly stale and retains every snapshot category',async()=>{
 const r=await readEditorialCatalogue('fixture','fixture',async()=>new Response(null,{status:403}));
 assert.equal(r.source.integrationVerified,false);assert.equal(r.source.stale,true);assert.ok(r.references.length>9);
});
test('blocked delivery produces repair missions without granting publication',()=>{
 const actions=editorialResolution(['BOOK_NOT_IN_CATALOG','APPROVED_MEDIA_REQUIRED','BOOK_NOT_IN_CATALOG','OWNER_VETO_OR_REVIEW_REQUIRED']);
 assert.equal(actions.length,3);assert.match(actions[0].action,/Notion/);
 assert.match(actions[1].action,/couverture/);assert.match(actions[2].action,/veto explicite/);
});

test('derive a book identifier from a declared Amazon link without approving publication',()=>{
 const p=page('new-book');
 const ref=normalizeEditorialPage({...p,properties:{...p.properties,'Lien principal':{url:'https://www.amazon.fr/dp/B012345678'}}});
 assert.equal(ref?.asin,'B012345678');
 assert.equal(editorialProposal(ref!).publishingEnabled,false);
});
