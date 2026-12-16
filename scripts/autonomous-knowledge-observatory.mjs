import fs from "node:fs/promises";
import path from "node:path";

const NOTION_API_KEY = process.env.NOTION_API_KEY;
const NOTION_VERSION = "2022-06-28";
const OUTPUT_DIR = path.resolve("public/knowledge-packs");

// Le Worker Cloudflare est le seul backend déployé à parler à Neon. Ce job
// tourne sans `pnpm install` (voir le workflow), donc il l'interroge en HTTP
// plutôt que d'ouvrir une connexion Postgres.
const PUBLISHER_API_URL = (process.env.PUBLISHER_API_URL
  || "https://blacklace-publisher-worker.benoitlubert.workers.dev").replace(/\/$/, "");
const USER_SOURCES_SLUG = "observatory-user-sources";

// Only the explicitly editorial Bazar catalogue is projected into public packs.
// Other Notion pages are traversed by the encrypted private checkpoint job.
const snapshot = JSON.parse(await fs.readFile(new URL("../publisher-worker/src/editorial-catalog-snapshot.json", import.meta.url), "utf8"));
const catalogueId = process.env.NOTION_EDITORIAL_CATALOG_DATABASE_ID || snapshot.databaseId;
const plain = v => Array.isArray(v) ? v.map(x=>x.plain_text??x.text?.content??"").join("") : "";
const property = p => plain(p?.title??p?.rich_text)||p?.select?.name||p?.url||"";
const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
async function readCatalogue(){
 const rows=[],seen=new Set();let cursor;
 do {
  const response=await fetch("https://api.notion.com/v1/databases/"+encodeURIComponent(catalogueId)+"/query",{
   method:"POST",headers:{Authorization:"Bearer "+NOTION_API_KEY,"Notion-Version":NOTION_VERSION,"Content-Type":"application/json"},
   body:JSON.stringify({page_size:100,...(cursor?{start_cursor:cursor}:{})}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error("Catalogue HTTP "+response.status);
  const data=await response.json();
  if(!Array.isArray(data.results))throw Error("Invalid catalogue response");
  for(const entry of data.results){
   if(entry.archived||entry.in_trash)continue;
   const p=entry.properties??{},title=property(p.Nom),slug=normalize(property(p.Slug)||title);
   if(!title||!slug||slug==="index"||slug===USER_SOURCES_SLUG||slug==="studio-media-inventory"||/retir|archiv|interdit|annul|suspend/i.test(property(p.Statut)))continue;
   const pitch=property(p["Pitch court"]).trim();
   if(!pitch)continue;
   let url=null;
   try{const u=new URL(property(p["Lien principal"]));if(u.protocol==="https:"&&!u.username&&!u.password)url=u.href;}catch{}
   rows.push({slug,title,pitch,url});
  }
  if(data.has_more){if(!data.next_cursor||seen.has(data.next_cursor))throw Error("Incomplete catalogue pagination");seen.add(data.next_cursor);cursor=data.next_cursor;}
  else cursor=undefined;
 }while(cursor);
 if(new Set(rows.map(r=>r.slug)).size!==rows.length)throw Error("Duplicate catalogue slug");
 return rows;
}
async function existingPack(slug){
 try{return JSON.parse(await fs.readFile(path.join(OUTPUT_DIR,slug+".json"),"utf8"));}catch(e){if(e.code==="ENOENT")return null;throw e;}
}
async function refreshCataloguePacks(){
 const rows=await readCatalogue(),index=[];
 for(const ref of rows){
  const existing=await existingPack(ref.slug);
  // Preserve richer, already committed sources; never scrape private text into a new public file.
  const pack=existing?.status==="verified"&&existing.source!=="notion-editorial-catalogue"?existing:{
   version:1,slug:ref.slug,status:"verified",source:"notion-editorial-catalogue",
   aliases:[ref.title],sources:[{id:"editorial:"+ref.slug,title:ref.title,url:ref.url,content:ref.pitch,capturedAt:new Date().toISOString()}],
   sourceCount:1,generatedAt:new Date().toISOString()
  };
  if(pack!==existing)await fs.writeFile(path.join(OUTPUT_DIR,ref.slug+".json"),JSON.stringify(pack,null,2)+"\n","utf8");
  index.push({slug:ref.slug,status:pack.status,sourceCount:pack.sourceCount,generatedAt:pack.generatedAt});
 }
 console.log("Editorial catalogue: "+rows.length+" public references");
 return index;
}

/**
 * Sources ajoutées à la main depuis l'Observatoire du dashboard.
 *
 * Elles vivaient auparavant uniquement dans le localStorage du navigateur :
 * ce job n'en voyait aucune, d'où un tableau de bord bloqué à 0 et des
 * sources jamais traitées. Elles sont désormais persistées dans Neon par le
 * Worker, et c'est cette file (`status=pending`) que l'on vide ici.
 */
async function fetchPendingUserSources() {
  const response = await fetch(`${PUBLISHER_API_URL}/api/observatory/sources?status=pending&limit=200`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Publisher API returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.configured === false) throw new Error("Publisher n'a pas de base Neon configurée.");
  return Array.isArray(payload.sources) ? payload.sources : [];
}

async function markUserSourcesProcessed(ids) {
  if (!ids.length) return;
  const response = await fetch(`${PUBLISHER_API_URL}/api/observatory/sources/mark-processed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`mark-processed returned HTTP ${response.status}`);
}

function userSourcesPack(sources) {
  return {
    version: 1,
    slug: USER_SOURCES_SLUG,
    status: sources.length ? "verified" : "empty",
    source: "publisher-observatory-user-sources",
    aliases: [],
    sources: sources.map((source) => ({
      id: source.id,
      title: source.name,
      url: source.kind === "url" || source.kind === "github" ? source.value : null,
      content: [
        source.summary,
        Array.isArray(source.pack?.patterns) && source.pack.patterns.length
          ? `Patterns : ${source.pack.patterns.join(", ")}`
          : "",
        Array.isArray(source.pack?.recommendations) && source.pack.recommendations.length
          ? `Recommandations : ${source.pack.recommendations.join(", ")}`
          : "",
      ].filter(Boolean).join("\n\n") || source.value,
      capturedAt: source.lastObservedAt,
      kind: source.kind,
      decision: source.decision,
      tags: source.tags ?? [],
      octopus: source.octopus ?? null,
    })),
    sourceCount: sources.length,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Volontairement isolé du pipeline Notion ci-dessus : une API Publisher
 * injoignable ne doit jamais faire échouer le rafraîchissement des packs
 * existants (Bazar du Feuch & co.).
 */
async function refreshUserSourcesPack() {
  try {
    const sources = await fetchPendingUserSources();
    const pack = userSourcesPack(sources);
    await fs.writeFile(
      path.join(OUTPUT_DIR, `${USER_SOURCES_SLUG}.json`),
      `${JSON.stringify(pack, null, 2)}\n`,
      "utf8",
    );
    await markUserSourcesProcessed(sources.map((source) => source.id));
    console.log(`${USER_SOURCES_SLUG}: ${sources.length} source(s) utilisateur traitée(s)`);
    return { slug: USER_SOURCES_SLUG, status: pack.status, sourceCount: pack.sourceCount, generatedAt: pack.generatedAt };
  } catch (error) {
    console.warn(`${USER_SOURCES_SLUG}: sources utilisateur non lues (${error.message})`);
    return null;
  }
}

async function main() {
  if (!NOTION_API_KEY) {
    throw new Error("NOTION_API_KEY is required for the autonomous observatory");
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const previous = await existingPack("index");
  const indexBySlug = new Map((previous?.packs??[]).map(entry=>[entry.slug,entry]));
  for(const entry of await refreshCataloguePacks())indexBySlug.set(entry.slug,entry);
  const index = [...indexBySlug.values()].filter(entry=>entry.slug!==USER_SOURCES_SLUG);

  const userSourcesEntry = await refreshUserSourcesPack();
  if (userSourcesEntry) index.push(userSourcesEntry);

  await fs.writeFile(
    path.join(OUTPUT_DIR, "index.json"),
    `${JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), packs: index }, null, 2)}\n`,
    "utf8",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
