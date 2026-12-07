import test from 'node:test';
import assert from 'node:assert/strict';
import {emaStudioSource,EMA_SUBJECT,verifiedEmaMessage} from '../gerard-studio-mail.ts';
const mail=()=>({messageId:'1a238c702a4a502e',labelIds:['INBOX'],payload:{headers:[
 {name:'Received',value:'from sender by mx.google.com with SMTPS'},
 {name:'Authentication-Results',value:'mx.google.com; dmarc=pass header.from=gmail.com'},
 {name:'From',value:'Benoît <benoitlubert@gmail.com>'},{name:'To',value:'gerardpoulpefiction@gmail.com'},{name:'Subject',value:EMA_SUBJECT}],
 parts:[{mimeType:'video/mp4',filename:'clip.mp4',body:{attachmentId:'real-attachment',size:12347299}}]}});
test('discovers recipient-side ID and only retrieves a verified owner attachment',async()=>{
 const calls:string[]=[];
 const source=await emaStudioSource(async(slug,args)=>{
  calls.push(slug);
  if(slug==='GMAIL_FETCH_EMAILS')return {data:{messages:[{messageId:mail().messageId}]}};
  if(slug==='GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID'){assert.equal(args.message_id,mail().messageId);return {data:mail()};}
  assert.equal(args.attachment_id,'real-attachment');
  return {data:{file:{s3url:'https://temp.abcd.r2.cloudflarestorage.com/source.mp4?signature=temporary'}}};
 });
 assert.equal(source.status,'source-located');assert.equal(source.publicationEnabled,false);
 assert.equal(source.message.id,mail().messageId);assert.equal(calls.length,3);
});
test('rejects spoofed owner headers, ambiguous sources and unexpected attachment hosts',async()=>{
 const bad=mail();bad.payload.headers[1].value='mx.google.com; dmarc=fail header.from=gmail.com';
 assert.throws(()=>verifiedEmaMessage(bad),/not-verified/);
 const duplicate=mail();duplicate.payload.headers.push({name:'From',value:'Benoît <benoitlubert@gmail.com>'});
 assert.throws(()=>verifiedEmaMessage(duplicate),/not-verified/);
 const wrong=mail();wrong.payload.headers[4].value='another subject';assert.throws(()=>verifiedEmaMessage(wrong),/not-verified/);
 await assert.rejects(emaStudioSource(async()=>({data:{messages:[{id:mail().messageId},{id:mail().messageId}]}})),/not-unique/);
 await assert.rejects(emaStudioSource(async(slug)=>({data:slug==='GMAIL_FETCH_EMAILS'?{messages:[{id:mail().messageId}]}:slug==='GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID'?mail():{file:{s3url:'https://evil.example/clip'}}})),/host-unexpected/);
});
