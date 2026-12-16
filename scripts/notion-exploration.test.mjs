import test from "node:test";
import assert from "node:assert/strict";
import {exploreNotion} from "./notion-exploration.mjs";
import {configuredProjects} from "../publisher-worker/src/garden/feed.mjs";

test("workspace resumes paginated search and nested traversal",async()=>{
 const visited=[],refs=[];
 const fetchImpl=async(url,init)=>{
  visited.push(String(url));
  const result=String(url).endsWith("/search")
   ? JSON.parse(init.body).start_cursor
     ? {results:[{object:"database",id:"db",last_edited_time:"1"}],has_more:false}
     : {results:[{object:"page",id:"p",last_edited_time:"1"}],has_more:true,next_cursor:"cursor"}
   : String(url).includes("/databases/")
     ? {results:[{object:"page",id:"db-page",last_edited_time:"1"}],has_more:false}
     : {results:String(url).includes("/blocks/p/")?[{object:"block",type:"toggle",id:"nested",has_children:true}]:[],has_more:false};
  return Response.json(result);
 };
 const a=await exploreNotion({apiKey:"test",fetchImpl,requestBudget:2,onReference:p=>refs.push(p.id)});
 assert.equal(a.complete,false);
 const b=await exploreNotion({apiKey:"test",fetchImpl,state:a.state,requestBudget:20,onReference:p=>refs.push(p.id)});
 assert.equal(b.error,null);assert.equal(b.complete,true);
 assert.ok(visited.some(u=>u.includes("/blocks/nested/")));
 assert.ok(visited.some(u=>u.includes("/databases/db/query")));
 assert.deepEqual(refs.sort(),["db-page","p"]);
 assert.equal(b.state.queue.length,0);
});
test("transient error retains search cursor",async()=>{
 const a=await exploreNotion({apiKey:"test",fetchImpl:async()=>new Response("",{status:429})});
 assert.equal(a.error,"NOTION_HTTP_429");
 assert.equal(a.complete,false);
});
test("Garden accepts public catalogue projects, not arbitrary private projects",()=>{
 const projects=configuredProjects({seeds:[{parcelId:"poulpe-fiction"},{parcelId:"new-book",title:"Un livre",editorialSource:"publisher-notion-catalogue"},{parcelId:"private-client",title:"Private"}]});
 assert.deepEqual(projects,[{id:"poulpe-fiction",label:"Poulpe Fiction"},{id:"new-book",label:"Un livre"}]);
});