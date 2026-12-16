import { fetchPublicPage, searchPublicWeb } from "../public-web-discovery";
import type { EditorialReference } from "../editorial-catalog";

export type WebEvidence = {url:string; title:string; excerpt:string; observedAt:string; kind:"page"|"search-snippet"; identityMatched:boolean};
export type WebEnrichment = {status:"read"|"search-only"|"unavailable"|"no-link"; evidence:WebEvidence[]; errors:string[]};
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function publicLink(value:string):string|null {
 try {
  const u=new URL(value);
  if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||
    /(^|\.)(localhost|local|internal|onion|lan|test|invalid|example)$/.test(u.hostname)||
    /^(\d+\.|\[)/.test(u.hostname))return null;
  // Never transmit workspace links, signed URLs or embedded credentials.
  if(/(^|\.)(notion\.so|notion\.site|notion\.com|app\.notion\.com)$/.test(u.hostname))return null;
  if([...u.searchParams.keys()].some(k=>/token|secret|signature|auth|password|credential|api.?key|session|code|sig|key|^x-amz-/i.test(k)))return null;
  u.hash="";return u.href;
 }catch{return null;}
}
function matchIdentity(ref:EditorialReference, text:string, url:string) {
 const name=normalize(ref.title), value=normalize(text);
 const asin=ref.asin.trim().toUpperCase();
 // An ASIN in the requested URL alone does not establish that the page loaded.
 return Boolean(name && value.includes(name) || /^[A-Z0-9]{10}$/.test(asin) && text.toUpperCase().includes(asin));
}
const blockedPage=(text:string)=>/captcha|robot check|verify you are (a )?human|automated access|access denied|enable javascript to continue|enter the characters you see/i.test(text);
const errorName=(e:unknown)=>e instanceof Error && /^[a-z0-9-]+$/i.test(e.message)?e.message:"public-read-unavailable";
export async function enrichEditorialReference(ref:EditorialReference, deps:{read?:typeof fetchPublicPage;search?:typeof searchPublicWeb;now?:()=>Date}={}):Promise<WebEnrichment>{
 const url=publicLink(ref.url);
 if(!url)return {status:"no-link",evidence:[],errors:[]};
 const read=deps.read??fetchPublicPage, search=deps.search??searchPublicWeb, now=deps.now??(()=>new Date());
 const errors:string[]=[];
 try {
  const result=await read(url,4200);
  const {title,content}=result.data;
  if(!blockedPage(title+" "+content)&&matchIdentity(ref,title+" "+content,url)){
   return {status:"read",errors,evidence:[{url,title,excerpt:content,observedAt:now().toISOString(),kind:"page",identityMatched:true}]};
  }
  errors.push("page-identity-unconfirmed-or-blocked");
 }catch(e){errors.push(errorName(e));}
 // Search public metadata, never try to evade a merchant's access restrictions.
 try{
  const host=new URL(url).hostname;
  const query=[ref.title,ref.asin,host==="amzn.eu"?"Amazon":host].filter(Boolean).join(" ");
  const result=await search(query);
  const evidence:WebEvidence[]=result.data.citations.flatMap(c=>{
   const source=publicLink(c.url);
   if(!source||!matchIdentity(ref,c.title+" "+c.description,source))return [];
   return [{url:source,title:c.title,excerpt:c.description,observedAt:now().toISOString(),kind:"search-snippet" as const,identityMatched:true}];
  });
  return {status:evidence.length?"search-only":"unavailable",evidence,errors};
 }catch(e){errors.push(errorName(e));return {status:"unavailable",evidence:[],errors};}
}
