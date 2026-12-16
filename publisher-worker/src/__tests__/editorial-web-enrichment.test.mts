import test from "node:test";
import assert from "node:assert/strict";
import {enrichEditorialReference} from "../knowledge/editorial-web-enrichment.ts";
import {resolveKnowledgePackage} from "../knowledge/knowledge-package-resolver.ts";
const ref={id:"terra",title:"TERRA",type:"Livre",status:"Disponible",pitch:"Une fable cosmique",url:"https://www.amazon.fr/dp/B0H4CN5MSH",asin:"B0H4CN5MSH",featured:false,pageId:"fixture"};
test("reads the declared public page, preserves provenance, does not search unnecessarily",async()=>{
 const result=await enrichEditorialReference(ref,{read:async(url)=>({engine:"fixture",data:{url,title:"TERRA",content:"Une fable cosmique sur la transmission."}}),search:async()=>{throw Error("unexpected-search")}});
 assert.equal(result.status,"read");assert.equal(result.evidence[0].url,ref.url);
 assert.equal(result.evidence[0].kind,"page");assert.ok(result.evidence[0].observedAt);
});
test("blocked merchant page falls back to matching search evidence without claiming live availability",async()=>{
 const result=await enrichEditorialReference(ref,{read:async(url)=>({engine:"fixture",data:{url,title:"Robot Check",content:"Captcha"}}),search:async()=>({engine:"fixture",executable:false,data:{citations:[{title:"TERRA",url:ref.url,description:"Une fable cosmique"},{title:"Another book",url:"https://example.org/book",description:"Unrelated"}]}})});
 assert.equal(result.status,"search-only");assert.equal(result.evidence.length,1);assert.equal(result.evidence[0].kind,"search-snippet");
});
test("private and signed links never reach an external provider",async()=>{
 for(const url of ["https://app.notion.com/p/private","https://127.0.0.1/","https://example.com/?token=secret"]){
  const r=await enrichEditorialReference({...ref,url},{read:async()=>{throw Error("unexpected-read")},search:async()=>{throw Error("unexpected-search")}});
  assert.equal(r.status,"no-link");assert.deepEqual(r.errors,[]);
 }
});
test("network failure does not invalidate existing knowledge",async()=>{
 const result=await enrichEditorialReference(ref,{read:async()=>{throw Error("public-fetch-http-429")},search:async()=>{throw Error("public-search-http-503")}});
 assert.equal(result.status,"unavailable");assert.equal(result.evidence.length,0);
});
test("real resolver integrates public observations even when a committed knowledge pack already exists",async(t)=>{
 const original=globalThis.fetch;
 const calls:string[]=[];
 t.mock.method(globalThis,"fetch",async(input:RequestInfo|URL)=>{
  const url=String(input);calls.push(url);
  if(url.includes("knowledge-packs/terra.json"))return Response.json({slug:"terra",status:"verified",sources:[{id:"book",title:"TERRA",content:"Une fable cosmique."}]});
  if(url.includes("api.notion.com/v1/databases/"))return Response.json({results:[{id:"fixture",properties:{Nom:{title:[{plain_text:"TERRA"}]},Slug:{rich_text:[{plain_text:"terra"}]},Type:{select:{name:"Livre"}},Statut:{select:{name:"Disponible"}},"Pitch court":{rich_text:[{plain_text:"Une fable cosmique"}]},"Lien principal":{url:ref.url},"ASIN broché":{rich_text:[{plain_text:ref.asin}]}}}],has_more:false});
  if(url.includes("api.keenable.ai/v1/fetch/public"))return Response.json({title:"TERRA",content:"TERRA : description publique du livre."});
  throw Error("unexpected-network-call");
 });
 try{
 const result=await resolveKnowledgePackage({NOTION_API_KEY:"fixture"},["terra"]);
 assert.equal(result.verified,true);assert.equal(result.diagnostics.webEnrichment?.status,"read");
 assert.match(result.prompt,/OBSERVATIONS WEB PUBLIQUES/);assert.match(result.prompt,/description publique du livre/);
 assert.equal(calls.length,3);
 }finally{globalThis.fetch=original;}
});
