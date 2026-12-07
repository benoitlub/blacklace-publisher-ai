/** Read the owner's existing Ema rush. No send, label change or publication. */
export const EMA_SUBJECT = 'Rush Morphic joint — FLÛTE ET RE-FLÛTE ! — montage Publisher';
export const EMA_QUERY = 'in:inbox from:benoitlubert@gmail.com subject:"' + EMA_SUBJECT + '"';
const record = (x: any): any => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
export function toolData(value: any): any {
  const outer = record(value);
  if (outer.successful === false) throw Error('gmail-read-tool-failed');
  return record(outer.data ?? outer);
}
export function verifiedEmaMessage(value: any) {
  const data = toolData(value);
  const id = data.messageId ?? data.id;
  const headers = data.payload?.headers;
  if (!/^[a-f0-9]{10,32}$/.test(id ?? '') || !data.labelIds?.includes('INBOX') || !Array.isArray(headers)) throw Error('gmail-source-invalid');
  const header = (name: string) => {
    const matches = headers.filter((h: any) => h.name?.toLowerCase() === name);
    return matches.length === 1 ? String(matches[0].value).trim() : '';
  };
  const sender = header('from');
  const received = headers.findIndex((h: any) => h.name?.toLowerCase() === 'received' && /\bby mx\.google\.com\b/i.test(h.value));
  const auth = received < 0 ? '' : headers.slice(received + 1).find((h: any) => h.name?.toLowerCase() === 'authentication-results')?.value ?? '';
  if (!(sender === 'benoitlubert@gmail.com' || /^[^<>]+ <benoitlubert@gmail\.com>$/.test(sender)) ||
      header('to') !== 'gerardpoulpefiction@gmail.com' || header('subject') !== EMA_SUBJECT ||
      header('in-reply-to') || header('references') || !/^mx\.google\.com\s*;/i.test(auth) ||
      !/;\s*dmarc=pass\b[^;]*\bheader\.from=gmail\.com(?:\s|;|$)/i.test(auth)) throw Error('gmail-owner-mail-not-verified');
  const flatten = (p: any): any[] => p.parts?.length ? p.parts.flatMap(flatten) : [p];
  const files = flatten(data.payload).filter((p: any) => p.filename);
  if (files.length !== 1 || files[0].mimeType !== 'video/mp4' || !files[0].body?.attachmentId ||
      !Number.isSafeInteger(files[0].body.size) || files[0].body.size < 12 || files[0].body.size > 20 * 1024 * 1024)
    throw Error('gmail-single-mp4-required');
  return { message: { id, labelIds: data.labelIds, payload: data.payload }, attachment: files[0] };
}
export async function emaStudioSource(execute: (slug: string, args: Record<string, unknown>) => Promise<unknown>) {
  const listing = toolData(await execute('GMAIL_FETCH_EMAILS', {user_id:'me',query:EMA_QUERY,max_results:2,ids_only:true}));
  if (!Array.isArray(listing.messages) || listing.messages.length !== 1 || listing.nextPageToken) throw Error('gmail-studio-source-not-unique');
  const id = listing.messages[0].messageId ?? listing.messages[0].id;
  if (!/^[a-f0-9]{10,32}$/.test(id ?? '')) throw Error('gmail-source-invalid');
  const {message,attachment} = verifiedEmaMessage(await execute('GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID',{user_id:'me',message_id:id,format:'full'}));
  if (message.id !== id) throw Error('gmail-source-id-mismatch');
  const file = toolData(await execute('GMAIL_GET_ATTACHMENT',{user_id:'me',message_id:id,attachment_id:attachment.body.attachmentId,file_name:'ema-rush.mp4'}));
  const url = new URL(file.file?.s3url ?? '');
  if (url.protocol !== 'https:' || !/^temp\.[a-f0-9]+\.r2\.cloudflarestorage\.com$/.test(url.hostname) || url.username || url.password || url.port) throw Error('gmail-attachment-host-unexpected');
  return {contract:'gerard-ema-studio-source-v1',status:'source-located',messageId:id,message,
    attachment:{id:attachment.body.attachmentId,size:attachment.body.size,url:url.href},publicationEnabled:false};
}
