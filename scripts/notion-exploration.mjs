// Resumable workspace discovery. Inventory contains metadata only; private
// page bodies and titles never enter the public knowledge-pack directory.
const API="https://api.notion.com/v1";
export async function exploreNotion({apiKey,state={},requestBudget=60,fetchImpl=fetch,onReference=()=>{}}){
 const next=structuredClone(state.version===1?state:{version:1,searchCursor:null,searchComplete:false,queue:[],seen:{},completed:{},cycle:0});
 if(next.searchComplete&&!next.queue.length){next.searchComplete=false;next.searchCursor=null;next.seen={};next.cycle++;}
 const headers={Authorization:"Bearer "+apiKey,"Notion-Version":"2022-06-28","Content-Type":"application/json"};
 let requests=0;
 const enqueue=(kind,id,edited="")=>{
  const key=kind+":"+id;
  if(!id||next.seen[key])return;
  next.seen[key]=true;
  if(edited&&next.completed[key]===edited)return;
  next.queue.push({kind,id,edited,cursor:null});
 };
 const getPage=async(url,init={})=>{
  requests++;
  const response=await fetchImpl(url,{...init,headers,signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error("NOTION_HTTP_"+response.status);
  const data=await response.json();
  if(!Array.isArray(data.results)||data.has_more&&!data.next_cursor)throw Error("NOTION_INCOMPLETE_PAGE");
  return data;
 };
 let error=null;
 while(requests<requestBudget){
  try{
   // Alternate catalogue enumeration and block traversal so neither starves.
   if(!next.searchComplete&&(!next.queue.length||requests%2===0)){
    const page=await getPage(API+"/search",{method:"POST",body:JSON.stringify({page_size:100,...(next.searchCursor?{start_cursor:next.searchCursor}:{})})});
    for(const entry of page.results){
     if(entry.archived||entry.in_trash)continue;
     if(entry.object==="page"){enqueue("blocks",entry.id,entry.last_edited_time);await onReference(entry);}
     if(entry.object==="database")enqueue("database",entry.id,entry.last_edited_time);
    }
    if(page.has_more&&next.searchCursor===page.next_cursor)throw Error("NOTION_REPEATED_CURSOR");
    next.searchCursor=page.has_more?page.next_cursor:null;next.searchComplete=!page.has_more;
   }else if(next.queue.length){
    const task=next.queue[0];
    const page=task.kind==="database"
     ?await getPage(API+"/databases/"+encodeURIComponent(task.id)+"/query",{method:"POST",body:JSON.stringify({page_size:100,...(task.cursor?{start_cursor:task.cursor}:{})})})
     :await getPage(API+"/blocks/"+encodeURIComponent(task.id)+"/children?page_size=100"+(task.cursor?"&start_cursor="+encodeURIComponent(task.cursor):""));
    for(const entry of page.results){
     if(entry.archived||entry.in_trash)continue;
     if(entry.object==="page")enqueue("blocks",entry.id,entry.last_edited_time);
     else if(entry.type==="child_database")enqueue("database",entry.id,entry.last_edited_time);
     else if(entry.has_children||entry.type==="child_page")enqueue("blocks",entry.id,entry.last_edited_time);
     // Explicitly declared public product references only; no automatic publication.
     if(entry.object==="page")await onReference(entry);
    }
    if(page.has_more){if(task.cursor===page.next_cursor)throw Error("NOTION_REPEATED_CURSOR");task.cursor=page.next_cursor;next.queue.push(next.queue.shift());}
    else{next.queue.shift();if(task.edited)next.completed[task.kind+":"+task.id]=task.edited;}
   }else break;
  }catch(e){error=/^NOTION_[A-Z_0-9]+$/.test(String(e.message))?String(e.message):"NOTION_READ_FAILED";break;}
 }
 return {state:next,requests,error,complete:next.searchComplete&&!next.queue.length,pending:next.queue.length};
}
