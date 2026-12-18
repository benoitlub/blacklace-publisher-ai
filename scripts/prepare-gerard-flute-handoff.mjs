import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const seedId = 'flute-et-reflute';
const base = 'https://blacklace-publisher-worker.benoitlubert.workers.dev';
const cover = 'https://raw.githubusercontent.com/benoitlub/poulpe-fiction/main/assets-import/books/flute-et-re-flute.jpg';
const expectedCover = '9a2be951e7630291bccf7754c8e3c72e5f637f50a5fdffcfefe8f3d38414c802';
const channelId = '6ac8c8226a5c39ccb65fdbf6';
const approvedHook = 'Le monde était parfait. Puis Ema a éternué.';
const sha = value => createHash('sha256').update(value).digest('hex');

export async function prepareFluteForGerard(fetcher = fetch) {
  async function get(url) {
    const response = await fetcher(url, {redirect:'error', signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('publisher-handoff-http-' + response.status);
    return response;
  }
  const [detail, target, artwork] = await Promise.all([
    get(base + '/api/social/books/catalog/' + seedId).then(r => r.json()),
    get(base + '/api/social/transports/buffer/book-target').then(r => r.json()),
    get(cover).then(r => r.arrayBuffer()),
  ]);
  const book = detail.book;
  if (book?.seedId !== seedId || book.author !== 'Benoît Lubert' ||
      detail.publishingEnabled !== false || !Array.isArray(detail.issues)) throw Error('unexpected-flute-catalogue');
  if (target.contract !== 'publisher-buffer-book-target-v1' || target.publishingEnabled !== false ||
      target.handle !== 'benoitlubert' || target.service !== 'instagram' ||
      target.selectedChannelId !== channelId) throw Error('unexpected-gerard-destination');
  const bytes = Buffer.from(artwork);
  if (book.media?.cover?.approved !== true || book.media.cover.url !== cover ||
      sha(bytes) !== expectedCover || bytes[0] !== 255 || bytes[1] !== 216) throw Error('unverified-flute-cover');
  if (!book.fallbacks?.some(item => item.approved === true && item.text === approvedHook) ||
      book.editorial?.approved !== true || book.editorial?.allowPromotion !== true ||
      book.inScope !== true) throw Error('unapproved-flute-copy');

  const issues = new Set(detail.issues.filter(issue => typeof issue === 'string'));
  const matchingDestination = book.verifiedMapping && /^B[A-Z0-9]{9}$/.test(book.asin ?? '') &&
      book.url === 'https://www.amazon.fr/dp/' + book.asin;
  if (!matchingDestination) issues.add('DESTINATION_UNVERIFIED');
  if (book.availability?.status !== 'available') issues.add('AVAILABILITY_UNCONFIRMED');
  if (detail.source?.integrationVerified !== true || detail.source.stale !== false)
    issues.add(detail.source?.reason === 'NOTION_HTTP_404' ? 'PUBLISHER_NOTION_HTTP_404' : 'PUBLISHER_SOURCE_UNVERIFIED');
  const blockers = [...issues].sort();
  // A verified book identity is not proof of stock or permission to post.
  const url = matchingDestination && !issues.has('DESTINATION_UNVERIFIED') ? book.url : null;
  const text = [book.title, approvedHook, url].filter(Boolean).join('\n\n');
  return {
    contract:'publisher-gerard-book-handoff-v1', emitter:'blacklace-publisher-ai', recipient:'poulpe-fiction/gerard',
    harvestId:'gerard-reviewed-' + seedId + '-' + sha(JSON.stringify([seedId,text,cover])).slice(0,20),
    seedId, title:book.title, author:book.author, preparedAt:new Date().toISOString(),
    status:blockers.length ? 'blocked' : 'awaiting-review', blockers,
    action:'do-not-schedule',
    copy:{text,strategy:'publisher-reviewed-book-handoff'},
    media:{url:cover,direct:true,official:true,approved:true,sha256:expectedCover,bytes:bytes.length},
    bookDestination:{verifiedUrl:url,candidateUrl:book.url,asin:book.asin,availability:book.availability?.status},
    compatibleNetworks:['instagram'],
    editorialRoute:{topic:'book',destination:{preferredProvider:'buffer',preferredAccount:'benoitlubert'}},
    transport:{provider:'buffer',draftOnly:true,channelId},
    provenance:{kind:'publisher-reviewed-catalogue',sourceStatus:detail.source?.kind,reason:detail.source?.reason??null},
    authorizationPolicy:{externalAction:'requires-human-approval'},approval:{status:'pending'},
    delivery:{status:'not-attempted',publishingEnabled:false}, scheduled:false, published:false,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = process.argv[2] ?? 'draft-packages';
  const handoff = await prepareFluteForGerard();
  await mkdir(directory,{recursive:true});
  await writeFile(join(directory,'flute-et-reflute.gerard-handoff.json'),JSON.stringify(handoff,null,2)+'\n');
  console.log(JSON.stringify({seedId:handoff.seedId,status:handoff.status,blockers:handoff.blockers,scheduled:false,published:false}));
}
