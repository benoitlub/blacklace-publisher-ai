import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPrompt, knowledgeExcerpt, resolveKnowledgePackage} from '../knowledge/knowledge-package-resolver.ts';
const item = (title:string, content:string) => ({id:title,title,content,universe:'terra',tags:['terra'],isMock:false});
test('large multilingual dossiers fit the provider budget without invented summaries',()=>{
 const sources=Array.from({length:5},(_,i)=>item('TERRA '+i, '🌍 Une phrase vérifiée.\n'.repeat(3000)));
 const prompt=buildPrompt('terra',sources);
 assert.ok(new TextEncoder().encode(prompt).length < 9000);
 assert.match(prompt,/N'invente aucun/);
 assert.ok(!prompt.includes('�'));
 assert.equal(knowledgeExcerpt('éé🌍',5),'éé');
});
test('committed product page wins over unrelated dossiers without a Notion dependency',async()=>{
 const original=globalThis.fetch; const calls:string[]=[];
 globalThis.fetch=async(input)=>{
  calls.push(String(input)); assert.match(String(input),/knowledge-packs\/terra.json$/);
  return Response.json({slug:'terra',status:'verified',sources:[
   {id:'unrelated',title:'Consulting',content:'terra '.repeat(10000)},
   {id:'book',title:'TERRA',content:'Une fable cosmique sur la transmission.'}
  ]});
 };
 try{
  const result=await resolveKnowledgePackage({NOTION_API_KEY:'unavailable'},['terra']);
  assert.equal(result.verified,true); assert.deepEqual(result.items.map(i=>i.title),['TERRA']);
  assert.match(result.prompt,/fable cosmique/); assert.ok(!result.prompt.includes('Consulting'));
  assert.equal(calls.length,1);
 }finally{globalThis.fetch=original;}
});

test('creativity can cross public projects while factual claims remain grounded',()=>{
 const prompt=buildPrompt('terra',[item('TERRA','Une fable cosmique.')]);
 assert.match(prompt,/rapprochements entre projets publics/);
 assert.match(prompt,/relations transmédia inédites/);
 assert.match(prompt,/confidentialité/);
 assert.match(prompt,/N'invente aucun produit/);
});
