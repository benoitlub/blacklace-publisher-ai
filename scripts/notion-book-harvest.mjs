import { createCipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Only the author's four chosen books. No pages/search, block reads,
// downloadable manuscript links, or public knowledge-pack writes.
const catalogue = 'daaaed81-35c1-43e1-a1b6-0f2efa567642';
// Keep the narrow four-book scope; read approved media and verified mappings from the shared editorial catalogue.
const catalog = JSON.parse(readFileSync(new URL('../publisher-worker/src/book-destinations-catalog.json', import.meta.url), 'utf8'));
const expected = new Map(['flute-et-reflute','la-grammaire-du-reel','les-chroniques-du-feuch','carrement'].map(slug=>{
 const entry=catalog.references.find(r=>r.id===slug);
 return [slug,{asin:entry?.verifiedMapping===true&&entry?.destinationEvidence?.format==='paperback'?entry.asin:null,
  hook:entry?.hook,cover:entry?.media?.cover?.approved===true?entry.media.cover.url:null}];
}));
const field = (x) => (x?.title ?? x?.rich_text)?.map(v=>v.plain_text??v.text?.content??'').join('').trim() ?? x?.select?.name ?? x?.url ?? '';
const safe = (value,n) => String(value??'').replace(/[\u0000-\u001f]/g,' ').slice(0,n).trim();

export async function harvestBooks({apiKey,fetchImpl=fetch,now=new Date()}={}) {
 if (!apiKey) throw Error('NOTION_BOOK_REVIEW_KEY_MISSING');
 const filter={and:[
  {property:'Type',select:{equals:'Livre'}},
  {or:[...expected.keys()].map(slug=>({property:'Slug',rich_text:{equals:slug}}))},
 ]};
 const response=await fetchImpl('https://api.notion.com/v1/databases/'+catalogue+'/query',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer '+apiKey,'Notion-Version':'2022-06-28','Content-Type':'application/json'},
  body:JSON.stringify({page_size:25,filter}),
 });
 if(!response.ok)throw Error('NOTION_BOOK_REVIEW_HTTP_'+response.status);
 const data=await response.json();
 if(!Array.isArray(data.results)||data.has_more)throw Error('NOTION_BOOK_REVIEW_INCOMPLETE');
 const bySlug=new Map();
 for(const entry of data.results){
  const p=entry.properties??{},slug=field(p.Slug);
  if(entry.object!=='page'||entry.archived||entry.in_trash||!expected.has(slug)||field(p.Type)!=='Livre')continue;
  if(bySlug.has(slug))throw Error('NOTION_BOOK_REVIEW_DUPLICATE');
  bySlug.set(slug,entry);
 }
 const books=[];
 for(const [slug,rule] of expected){
  const row=bySlug.get(slug),p=row?.properties??{};
  const reasons=[];
  const bookUrl=rule.asin?'https://www.amazon.fr/dp/'+rule.asin:null;
  const destination=bookUrl&&field(p['ASIN broché'])===rule.asin&&field(p['Lien principal'])===bookUrl?bookUrl:null;
  if(!row)reasons.push('NO_CATALOGUE_ROW');
  if(row&&!field(p['Pitch court']))reasons.push('PITCH_MISSING');
  if(row&&field(p.Statut)!=='Disponible')reasons.push('EDITORIAL_STATUS_NOT_AVAILABLE');
  if(!rule.asin)reasons.push('NO_CONFIRMED_PAPERBACK');
  else if(!destination)reasons.push('DESTINATION_UNVERIFIED');
  if(!rule.cover)reasons.push('APPROVED_COVER_NOT_LINKED');
  const edited=Date.parse(row?.last_edited_time??'');
  books.push({slug,status:reasons.length?'blocked':'ready-for-editorial-review',reasons,
   changedWithin48Hours:Number.isFinite(edited)&&edited<=now&&now-edited<48*3600000,
   title:row?safe(field(p.Nom),160):null,pitch:row?safe(field(p['Pitch court']),360):null,
   hook:rule.hook??null,destination,cover:rule.cover??null,
   liveAvailabilityVerified:false,approval:'pending',publish:false});
 }
 return {schema:'publisher-gerard-private-book-harvest-v1',recipient:'gerard',capturedAt:now.toISOString(),publishingEnabled:false,books};
}
export function sealBookHarvest(receipt,apiKey){
 const salt=randomBytes(16),nonce=randomBytes(12);
 const key=Buffer.from(hkdfSync('sha256',Buffer.from(apiKey),salt,Buffer.from('publisher-gerard-book-harvest-v1'),32));
 const cipher=createCipheriv('aes-256-gcm',key,nonce);
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify(receipt),'utf8'),cipher.final()]);
 return Buffer.concat([Buffer.from('BOOK1'),salt,nonce,cipher.getAuthTag(),ciphertext]);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try {
  const apiKey=process.env.NOTION_API_KEY, dir=process.argv[2]??'private-book-harvest';
  const review=await harvestBooks({apiKey});
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'gerard-book-review.enc'),sealBookHarvest(review,apiKey),{mode:0o600});
  console.log(JSON.stringify({read:'catalogue-properties-only',rowsMatched:review.books.filter(x=>x.title).length,
    books:review.books.map(({slug,status,reasons,changedWithin48Hours})=>({slug,status,reasons,changedWithin48Hours})),
    writesToNotion:0,writesToSocialProviders:0,publishingEnabled:false}));
 }catch(error){console.error(/^NOTION_BOOK_REVIEW_[A-Z0-9_]+$/.test(error?.message)?error.message:'NOTION_BOOK_REVIEW_UNAVAILABLE');process.exitCode=1;}
}
