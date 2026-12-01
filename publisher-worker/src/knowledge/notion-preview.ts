import {
  mockDiagnostics,
  type BlacklaceKnowledgeItem,
  type KnowledgeEnv,
  type NotionDiagnostics,
} from "./notion";

/**
 * Diagnostic de la source de connaissance pour la carte du tableau de bord.
 *
 * `fetchBlacklaceKnowledgeWithDiagnostics` exige NOTION_DATABASE_ID ou
 * NOTION_PAGE_ID. Or ce dépôt n'en a aucun : le job nocturne
 * (scripts/autonomous-knowledge-observatory.mjs) et le résolveur de Knowledge
 * Packages atteignent Notion par l'API de recherche, sans identifiant. La
 * carte annonçait donc « mock » alors que la génération de contenu, elle,
 * tourne sur du vrai Notion.
 *
 * Ce diagnostic de connexion échantillonne toujours le workspace via la
 * recherche. Un ancien identifiant de base/page ne doit pas masquer une
 * connexion active. La résolution de contenu conserve ses chemins dédiés
 * pour les bases/pages explicitement configurées.
 */

const NOTION_API_URL = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

/**
 * Un Worker n'a ni le budget CPU ni le budget de sous-requêtes pour parcourir
 * tout l'espace de travail : searchNotionWorkspaceKnowledge pagine sans
 * limite et lit les blocs en profondeur, ce qui convient à une mission mais
 * pas à une carte d'état. On échantillonne donc les pages les plus récemment
 * modifiées, et on ne lit qu'un niveau de blocs par page.
 */
const SAMPLE_SIZE = 10;

interface NotionSearchPage {
  object?: string;
  id: string;
  properties?: Record<string, unknown>;
}

interface NotionBlock {
  type: string;
  [key: string]: unknown;
}

function headers(apiKey: string) {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json",
  };
}

function richText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((item) => (item && typeof item === "object" && typeof (item as Record<string, unknown>).plain_text === "string"
      ? (item as Record<string, string>).plain_text
      : ""))
    .join("");
}

function pageTitle(page: NotionSearchPage): string {
  for (const property of Object.values(page.properties ?? {})) {
    if (!property || typeof property !== "object") continue;
    const record = property as Record<string, unknown>;
    if (record.type === "title" || Array.isArray(record.title)) {
      const title = richText(record.title);
      if (title) return title;
    }
  }
  return "Page Notion";
}

function blockText(block: NotionBlock): string {
  const payload = block[block.type];
  if (!payload || typeof payload !== "object") return "";
  return richText((payload as Record<string, unknown>).rich_text);
}

async function readFirstLevelBlocks(apiKey: string, pageId: string): Promise<string> {
  const response = await fetch(`${NOTION_API_URL}/blocks/${pageId}/children?page_size=100`, {
    headers: headers(apiKey),
  });
  // Une page illisible (permissions, page vide) ne doit pas faire échouer tout
  // le diagnostic : elle compte simplement pour un contenu vide.
  if (!response.ok) return "";
  const payload = (await response.json()) as { results?: NotionBlock[] };
  return (payload.results ?? []).map(blockText).filter(Boolean).join("\n\n").trim();
}

async function searchDiagnostics(apiKey: string): Promise<NotionDiagnostics> {
  const response = await fetch(`${NOTION_API_URL}/search`, {
    method: "POST",
    headers: headers(apiKey),
    body: JSON.stringify({
      filter: { property: "object", value: "page" },
      sort: { direction: "descending", timestamp: "last_edited_time" },
      page_size: SAMPLE_SIZE,
    }),
  });

  if (!response.ok) {
    throw new Error(`Notion API error: ${response.status} ${response.statusText}`);
  }

  const payload = (await response.json()) as { results?: NotionSearchPage[] };
  const pages = (payload.results ?? []).filter((page) => page.object === undefined || page.object === "page");

  const items: BlacklaceKnowledgeItem[] = [];
  for (const page of pages) {
    items.push({
      id: page.id,
      title: pageTitle(page),
      universe: "Blacklace",
      content: await readFirstLevelBlocks(apiKey, page.id),
      tags: ["notion-workspace"],
      isMock: false,
    });
  }

  // An empty search establishes visibility, not the page's actual sharing settings.
  if (!items.length) {
    return mockDiagnostics("Notion répond, mais aucune page n'est visible via la recherche de cette intégration.");
  }

  return {
    connected: true,
    source: "notion",
    title: `Espace de travail Notion — ${items.length} page(s) récemment modifiée(s)`,
    charCount: items.reduce((sum, item) => sum + item.content.length, 0),
    sectionCount: items.length,
    error: null,
    items,
  };
}

/** Optional connection diagnosis: identify this token's bot, never return credentials or owner data. */
export async function notionIntegrationIdentity(env: KnowledgeEnv) {
  if (!env.NOTION_API_KEY) return {status:'not-configured',id:null,name:null};
  try {
    const response=await fetch(`${NOTION_API_URL}/users/me`,{
      method:'GET',headers:headers(env.NOTION_API_KEY),signal:AbortSignal.timeout(5000),
    });
    if(!response.ok)return {status:'unavailable',id:null,name:null,httpStatus:response.status};
    const data=await response.json() as {type?:unknown;id?:unknown;name?:unknown};
    if(data.type!=='bot'||typeof data.id!=='string'||!/^[a-f0-9-]{32,36}$/i.test(data.id))
      return {status:'unavailable',id:null,name:null,error:'NOTION_IDENTITY_INVALID_RESPONSE'};
    const name=typeof data.name==='string'?data.name.split(env.NOTION_API_KEY).join('[redacted]').slice(0,160):null;
    return {status:'identified',id:data.id,name};
  }catch{return {status:'unavailable',id:null,name:null,error:'NOTION_IDENTITY_UNAVAILABLE'};}
}

export async function knowledgeSourceDiagnostics(env: KnowledgeEnv): Promise<NotionDiagnostics> {
  // Le diagnostic d'état teste la connexion Notion elle-même. Un ancien
  // PAGE_ID/DATABASE_ID ne doit pas masquer un workspace réellement accessible.
  if (!env.NOTION_API_KEY) {
    return mockDiagnostics("NOTION_API_KEY n'est pas configuré dans le Worker.");
  }

  try {
    return await searchDiagnostics(env.NOTION_API_KEY);
  } catch (error) {
    return mockDiagnostics(error instanceof Error ? error.message : "Erreur inconnue lors de l'appel à Notion");
  }
}
