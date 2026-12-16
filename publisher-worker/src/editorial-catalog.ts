import snapshot from './editorial-catalog-snapshot.json';
import {bookCatalog, type Book} from './book-catalog';

export type EditorialReference = {id:string;title:string;type:string;status:string;pitch:string;url:string;asin:string;featured:boolean;pageId:string};
const plain=(v:any):string=>Array.isArray(v)?v.map(x=>x.plain_text??x.text?.content??'').join(''):'';
const property=(v:any):string=>plain(v?.title??v?.rich_text)||v?.select?.name||v?.url||'';
const slug=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const safeUrl=(v:string)=>{try {const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
export function normalizeEditorialPage(page:any):EditorialReference|null {
 if(page.archived||page.in_trash)return null;
 const p=page.properties??{}, title=property(p.Nom), id=slug(property(p.Slug)||title);
 const url=safeUrl(property(p['Lien principal']));
 const asinFromUrl=()=>{try{const u=new URL(url);return /^(www\.)?amazon\.(fr|com|es|de|it|co\.uk)$/i.test(u.hostname)?u.pathname.match(/\/dp\/([A-Z0-9]{10})(?:\/|$)/i)?.[1]?.toUpperCase()??"":"";}catch{return "";}};
 if(!title||!id||!page.id)return null;
 return {id,title,type:property(p.Type)||'Non classé',status:property(p.Statut)||'Non renseigné',
 pitch:property(p['Pitch court']),url,asin:property(p['ASIN broché'])||property(p['ASIN Kindle'])||asinFromUrl(),
 featured:p['À mettre en avant']?.checkbox===true,pageId:String(page.id).replace(/-/g,'')};
}
export function rankEditorialReferences(rows:EditorialReference[], history:Record<string,number>={}) {
 return [...rows].sort((a,b)=>(history[a.id]??0)-(history[b.id]??0)||Number(b.featured)-Number(a.featured)||a.id.localeCompare(b.id));
}
export async function readEditorialCatalogue(apiKey?:string, databaseId=snapshot.databaseId, fetchImpl:typeof fetch=fetch) {
 const fallback=(reason:string)=>({references:rankEditorialReferences(snapshot.references),source:{kind:'notion-snapshot',integrationVerified:false,stale:true,reason,checkedAt:snapshot.checkedAt}});
 if(!apiKey)return fallback('NOTION_API_KEY_MISSING');
 try {
  const refs:EditorialReference[]=[];const seen=new Set<string>();let cursor:string|undefined;
  do {
   const response=await fetchImpl('https://api.notion.com/v1/databases/'+encodeURIComponent(databaseId)+'/query',{
    method:'POST',headers:{Authorization:'Bearer '+apiKey,'Notion-Version':'2022-06-28','Content-Type':'application/json'},
    body:JSON.stringify({page_size:100,...(cursor?{start_cursor:cursor}:{})}),signal:AbortSignal.timeout(10000)});
   if(!response.ok)return fallback('NOTION_HTTP_'+response.status);
   const data=await response.json() as any;
   if(!Array.isArray(data.results))return fallback('NOTION_INVALID_RESPONSE');
   for(const page of data.results){const ref=normalizeEditorialPage(page);if(ref)refs.push(ref);}
   if(data.has_more){if(!data.next_cursor||seen.has(data.next_cursor))return fallback('NOTION_INCOMPLETE_PAGINATION');seen.add(data.next_cursor);cursor=data.next_cursor;}
   else cursor=undefined;
  }while(cursor);
  if(new Set(refs.map(r=>r.id)).size!==refs.length)return fallback('NOTION_DUPLICATE_SLUG');
  return {references:rankEditorialReferences(refs),source:{kind:'publisher-notion-integration',integrationVerified:true,stale:false,reason:null,checkedAt:new Date().toISOString()}};
 }catch{return fallback('NOTION_READ_UNAVAILABLE');}
}
export function editorialProposal(ref:EditorialReference) {
 return {...ref, intent:ref.status==='Disponible'?'promotion-draft':'discovery-draft',
  readiness:'proposal',publishingEnabled:false,requiresEditorialReview:true};
}
/** New catalogue entries are discoverable before verification, never implicitly authorized. */
export function expandedBookCatalogue(refs:EditorialReference[]) {
 const existing=bookCatalog.references;
 const additions=refs.filter(r=>r.type==='Livre'&&!existing.some(b=>[b.id,b.seedId,...b.aliases].includes(r.id))).map(r=>({
  id:r.id,seedId:r.id,title:r.title,aliases:[],asin:r.asin,url:r.url,verifiedMapping:false,summary:r.pitch,editorialAngle:r.pitch,
  editorial:{approved:false,allowPromotion:false},availability:{status:'unconfirmed',source:'notion-catalogue',independentlyVerified:false},
  source:{url:'https://app.notion.com/p/'+r.pageId,pageId:r.pageId,lastEditedAt:snapshot.checkedAt,checkedAt:snapshot.checkedAt,reader:'publisher-catalogue-discovery'},
  fallbacks:[],inScope:true,media:{cover:null,photos:[]},rules:{minimumSpacingHours:48,noSpoilers:true,forbiddenMentions:[],approvedCopyOnly:false}
 }) as unknown as Book);
 return {...bookCatalog,references:[...existing,...additions]};
}

/** A proposed remedy is work to do, never evidence that a delivery is safe. */
export function editorialResolution(issues:string[]) {
 const actions:Record<string,string>={
  BOOK_OUTSIDE_CAMPAIGN:"Proposer un angle hors campagne, sans annuler une interdiction explicite.",
  BOOK_NOT_IN_CATALOG:"Rechercher la fiche Notion et identifier la référence.",
  OWNER_VETO_OR_REVIEW_REQUIRED:"Vérifier la décision éditoriale ; respecter tout veto explicite.",
  EDITORIAL_METADATA_MISSING:"Compléter le pitch depuis les sources de l'auteur.",
  APPROVED_MEDIA_REQUIRED:"Rechercher une couverture ou photo officielle du projet, ou préparer un concept visuel distinct.",
  DESTINATION_UNVERIFIED:"Vérifier la destination avant tout appel à l'achat.",
  AVAILABILITY_UNCONFIRMED:"Présenter le projet sans prétendre qu'il est disponible à l'achat.",
  KNOWLEDGE_PACKAGE_NOT_VERIFIED:"Rechercher les sources et préparer des hypothèses clairement étiquetées.",
  EDITORIAL_TRANSFORMATION_REQUIRED:"Transformer la récolte en article, accroche ou scénario original.",
 };
 return [...new Set(issues)].map(code=>({code,action:actions[code]??"Analyser et corriger la cause avant diffusion."}));
}
