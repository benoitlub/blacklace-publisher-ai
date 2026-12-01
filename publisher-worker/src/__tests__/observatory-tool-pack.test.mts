import test from 'node:test';
import assert from 'node:assert/strict';
import { buildObservatoryToolPack } from '../db.ts';
const row=(id:string,name:string,capabilities:string[],confidence=.9)=>({id,name,category:'tool',summary:name,value:'https://example.org/'+id,
  tags:capabilities,pack:{capabilities},average_confidence:confidence,decision:'watch',observation_count:1});
function sqlFor(rows:unknown[]){return (async(strings:TemplateStringsArray)=> strings.join('').includes('SELECT * FROM observatory_sources')?rows:[]) as any;}

test('accented voice queries still match audio capabilities after normalization',async()=>{
  const result=await buildObservatoryToolPack(sqlFor([row('voice','Voix audio',['voice.generate']),row('other','Calendrier',['calendar.read'])]),{seedId:'projet-alpha',deliverable:'Création de voix'});
  assert.deepEqual(result.tools.map(t=>t.id),['voice']);
});
test('confidence alone cannot make an unrelated tool relevant to a video request',async()=>{
  const result=await buildObservatoryToolPack(sqlFor([row('other','Contacts',['contacts.read'],.99),row('video','Montage vidéo',['video.generate'],.5)]),{seedId:'projet-alpha',deliverable:'video.generate'});
  assert.deepEqual(result.tools.map(t=>t.id),['video']);
});
test('explicit ignored sources stay excluded and an unfiltered inventory is still possible',async()=>{
  const result=await buildObservatoryToolPack(sqlFor([row('normal','Outil',['knowledge.search']),{...row('ignore','Outil',['knowledge.search']),decision:'ignore'}]),{seedId:''});
  assert.deepEqual(result.tools.map(t=>t.id),['normal']);
});
