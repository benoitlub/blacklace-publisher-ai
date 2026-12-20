import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discoverBlacklaceMissions} from '../gerard-studio-mail.ts';
const ids=['1a29400000000001','1a29400000000002','1a29400000000003','1a29400000000004','1a29400000000005'];
const subject='Mission #63 — [Blacklace] Café Birdy';
function message(id:string,from:string,sub=subject,mime='application/zip',labels=['INBOX']){
 return {id,labelIds:labels,payload:{headers:[
   {name:'Received',value:'from mail.gmail.com by mx.google.com with ESMTPS'},
   {name:'Authentication-Results',value:'mx.google.com; dmarc=pass header.from=gmail.com'},
   {name:'From',value:from},{name:'To',value:'gerardpoulpefiction@gmail.com'},{name:'Subject',value:sub}
 ],parts:[{filename:'reference',mimeType:mime,body:{attachmentId:'secret-attachment',size:256}}]},snippet:'not for relay'};
}
test('only opt-in owner inbox media, without fetching attachments or returning content',async()=>{
 const good='Benoît <benoitlubert@gmail.com>';
 const rows=[message(ids[0],good), message(ids[1],'lubertvlc@gmail.com'),message(ids[2],good,'Mission #63 — Café Birdy'),message(ids[3],good,subject,'video/mp4'),message(ids[4],good,subject,'application/zip',['TRASH'])];
 const x=await discoverBlacklaceMissions(async (tool,args)=>{
  if(tool==='GMAIL_FETCH_EMAILS'){assert.match(String(args.query),/in:inbox.*from:benoitlubert/);return {data:{messages:ids.map(id=>({id}))}};}
  assert.equal(tool,'GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID');
  return {data:rows.find(m=>m.id===args.message_id)};
 });
 assert.deepEqual(x.candidates,[{messageId:ids[0],subject,missionNumber:63}]);
 assert.equal(x.rejected,3); assert.equal(x.publicationEnabled,false);
});
test('bounded discovery refuses an incomplete result',async()=>{
 await assert.rejects(discoverBlacklaceMissions(async()=>({data:{messages:[],nextPageToken:'next'}})),/list-incomplete/);
});
