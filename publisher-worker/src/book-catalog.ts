import catalog from './book-destinations-catalog.json';

export const bookCatalog = catalog;
export type Book = (typeof catalog.references)[number];
const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function catalogBook(id: string): Book | undefined {
  return catalog.references.find(book => [book.id, book.seedId, book.title, ...book.aliases].some(key => norm(key) === norm(id)));
}
export function approvedBookMedia(book: Book): string[] {
  const media: Array<{url: string; approved: boolean} | null> = [book.media.cover, ...book.media.photos];
  return media.filter((value): value is {url: string; approved: boolean} => Boolean(value?.approved && /^https:\/\//.test(value.url))).map(value => value.url);
}
/** Editorial readiness is distinct from current store availability and a delivery receipt. */
export function bookIssues(book: Book | undefined, network = 'instagram', text?: string, mediaUrl?: string): string[] {
  if (!book) return ['BOOK_NOT_IN_CATALOG'];
  const issues: string[] = [];
  if (!book.inScope) issues.push('BOOK_OUTSIDE_CAMPAIGN');
  if (!book.editorial.approved || !book.editorial.allowPromotion) issues.push('OWNER_VETO_OR_REVIEW_REQUIRED');
  if (book.availability.status !== 'available') issues.push('AVAILABILITY_UNCONFIRMED');
  if (!book.verifiedMapping || book.url !== `https://www.amazon.fr/dp/${book.asin}` || !/^[A-Z0-9]{10}$/.test(book.asin)) issues.push('DESTINATION_UNVERIFIED');
  if (!book.summary || !book.editorialAngle || !book.fallbacks.some(copy => copy.approved && copy.text)) issues.push('EDITORIAL_METADATA_MISSING');
  const media = approvedBookMedia(book);
  if (network !== 'facebook' && !media.length) issues.push('APPROVED_MEDIA_REQUIRED');
  if (mediaUrl && !media.includes(mediaUrl)) issues.push('MEDIA_NOT_APPROVED_FOR_BOOK');
  if (text !== undefined) {
    const urls = text.match(/https?:\/\/[^\s<>]+/g) ?? [];
    if (urls.length !== 1 || urls[0] !== book.url) issues.push('COPY_DESTINATION_MISMATCH');
    if (book.rules.forbiddenMentions.some(term => norm(text).includes(norm(term)))) issues.push('EDITORIAL_RULE_VIOLATION');
    if(book.rules.approvedCopyOnly && !book.fallbacks.some(copy=>copy.approved && [copy.text,`${book.title}\n\n${copy.text}\n\n${book.url}`].includes(text))) issues.push('UNREVIEWED_COPY');
  }
  return issues;
}

const plain = (value: unknown): string => Array.isArray(value) ? value.map(item => {
  const v = item as {plain_text?: string; text?: {content?: string}};
  return v.plain_text ?? v.text?.content ?? '';
}).join('') : '';
function property(value: any): string {
  if (!value) return '';
  if (value.type === 'checkbox') return value.checkbox ? 'yes' : 'no';
  return plain(value.title ?? value.rich_text) || value.select?.name || value.url || '';
}

/** Uses Publisher's own integration; a ChatGPT connector read is never substituted. */
export async function readPublisherBook(book: Book, apiKey: string | undefined, {fetchImpl = fetch, now = new Date()} = {}) {
  const ageDays = Math.max(0, Math.floor((now.getTime() - Date.parse(book.source.lastEditedAt)) / 86400000));
  const fallback = (reason: string) => ({book, issues: bookIssues(book), source: {kind: 'validated-local-snapshot', integrationVerified: false,
    checkedAt: now.toISOString(), snapshotEditedAt: book.source.lastEditedAt, ageDays, stale: true, reason}});
  if (!apiKey) return fallback('NOTION_API_KEY_MISSING');
  const headers = {Authorization: `Bearer ${apiKey}`, 'Notion-Version': '2022-06-28'};
  let remaining = 8;
  async function get(path: string) {
    if (--remaining < 0) throw Error('NOTION_READ_INCOMPLETE');
    const response = await fetchImpl(`https://api.notion.com/v1/${path}`, {headers, signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw Error(response.status === 429 ? `NOTION_RATE_LIMITED_RETRY_AFTER_${response.headers.get('retry-after') ?? 'unknown'}` : `NOTION_HTTP_${response.status}`);
    return response.json() as Promise<Record<string, any>>;
  }
  async function blocks(id: string, depth = 0): Promise<string[]> {
    if (depth > 4) throw Error('NOTION_READ_INCOMPLETE');
    const text: string[] = [];
    let cursor = '';
    do {
      const page = await get(`blocks/${id}/children?page_size=100${cursor ? '&start_cursor='+encodeURIComponent(cursor) : ''}`);
      for (const block of page.results ?? []) {
        text.push(plain(block[block.type]?.rich_text));
        if (block.has_children) text.push(...await blocks(block.id, depth+1));
      }
      if (page.has_more && !page.next_cursor) throw Error('NOTION_READ_INCOMPLETE');
      cursor = page.has_more ? page.next_cursor : '';
    } while (cursor);
    return text;
  }
  try {
    const page = await get(`pages/${book.source.pageId}`);
    if (page.archived || page.in_trash) return {book:{...book,editorial:{...book.editorial,allowPromotion:false}},issues:['OWNER_VETO_OR_REVIEW_REQUIRED'],source:{kind:'publisher-notion-integration',integrationVerified:true,checkedAt:now.toISOString(),ageDays:0,stale:false,reason:'NOTION_PAGE_ARCHIVED'}};
    const fields = Object.fromEntries(Object.entries(page.properties ?? {}).map(([key,value]) => [key,property(value)]));
    const text = (await blocks(book.source.pageId)).join('\n');
    const issues: string[] = [];
    const updated = structuredClone(book);
    const metadataPresent=fields['Pitch court']===book.summary || text.includes(book.summary);
    if(!metadataPresent){updated.editorial.approved=false;issues.push('NOTION_EDITORIAL_METADATA_INCOMPLETE');}
    if(String(page.id??'').replace(/-/g,'')!==book.source.pageId.replace(/-/g,'')){updated.editorial.approved=false;issues.push('NOTION_PAGE_ID_MISMATCH');}
    if (fields['À mettre en avant'] && /^(no|false|__NO__)$/i.test(fields['À mettre en avant'])) updated.editorial.allowPromotion = false;
    if (fields.Statut && fields.Statut !== 'Disponible') updated.availability.status = 'unconfirmed';
    if (Object.hasOwn(page.properties??{},'Lien principal') && fields['Lien principal'] !== book.url) {updated.verifiedMapping = false; issues.push('DESTINATION_CHANGED');}
    if (Object.hasOwn(page.properties??{},'Pitch court') && fields['Pitch court'] !== book.summary) {updated.editorial.approved = false; issues.push('EDITORIAL_SNAPSHOT_CHANGED');}
    if ('hook' in book && book.hook && !text.includes(book.hook)) {updated.editorial.approved=false;issues.push('APPROVED_HOOK_NOT_FOUND');}
    if (fields.Nom && ![book.title,book.seedId,...book.aliases].some(value=>norm(value)===norm(fields.Nom))) {updated.editorial.approved=false;issues.push('TITLE_MISMATCH');}
    return {book: updated, issues: [...bookIssues(updated), ...issues], source: {kind:'publisher-notion-integration',integrationVerified:true,
      checkedAt:now.toISOString(),pageId:page.id,lastEditedAt:page.last_edited_time,ageDays:0,stale:false,metadataVerified:updated.editorial.approved,hookFound:'hook' in book ? text.includes(book.hook ?? '') : null}};
  } catch (error) {
    const reason = error instanceof Error && /^NOTION_[A-Z0-9_]+$/.test(error.message) ? error.message : 'NOTION_READ_UNAVAILABLE';
    return fallback(reason);
  }
}
