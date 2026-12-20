/** Read the owner's existing Ema rush. No send, label change or publication. */
export const EMA_SUBJECT = 'Rush Morphic joint — FLÛTE ET RE-FLÛTE ! — montage Publisher';
const BLACKLACE_LEGACY_SUBJECT = 'Mission — Nouveaux décors Blacklace Island — transfert Publisher / Metaverse Creator';
const isBlacklaceMission = (subject: string) => subject === BLACKLACE_LEGACY_SUBJECT || /^Mission #[1-9][0-9]* — [^\r\n]{1,180}$/u.test(subject);
export const EMA_QUERY = 'in:inbox from:benoitlubert@gmail.com subject:"' + EMA_SUBJECT + '"';
const record = (x: any): any => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
export function toolData(value: any): any {
  const outer = record(value);
  if (outer.successful === false) throw Error('gmail-read-tool-failed');
  return record(outer.data ?? outer);
}
export function verifiedEmaMessage(value: any, allowArchived = false) {
  const data = toolData(value);
  const id = data.messageId ?? data.id;
  const headers = data.payload?.headers;
  if (!/^[a-f0-9]{10,32}$/.test(id ?? '') || (!Array.isArray(data.labelIds) || data.labelIds.some((l:string)=>['TRASH','SPAM','SENT','DRAFT'].includes(l)) || (!allowArchived && !data.labelIds.includes('INBOX'))) || !Array.isArray(headers)) throw Error('gmail-source-invalid');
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

/** Explicit mission import, preserving the existing owner authentication checks. */
export function verifiedMissionMessage(value: any, subject: string) {
  if ((!/^Mission #[1-9][0-9]* — .{1,180}$/.test(subject) && subject !== "Mission — Nouveaux décors Blacklace Island — transfert Publisher / Metaverse Creator")) throw Error('gmail-source-invalid');
  const data = toolData(value);
  const headers = data.payload?.headers;
  if (!Array.isArray(headers)) throw Error('gmail-source-invalid');
  const subjects = headers.filter((h: any) => h.name?.toLowerCase() === 'subject');
  if (subjects.length !== 1 || subjects[0].value !== subject) throw Error('gmail-owner-mail-not-verified');
  const flatten = (p: any): any[] => p.parts?.length ? p.parts.flatMap(flatten) : [p];
  const files = flatten(data.payload).filter((p: any) => p.filename);
  const allowed: Record<string,string> = {'video/mp4':'mp4','audio/mpeg':'mp3','audio/wav':'wav','image/png':'png','image/jpeg':'jpg','application/pdf':'pdf','text/plain':'txt'};
  if (isBlacklaceMission(subject)) Object.assign(allowed, {'application/zip':'zip','application/x-zip-compressed':'zip'});
  if (!files.length || files.length > 10 || files.some((p: any) => !Object.hasOwn(allowed,p.mimeType) || !p.body?.attachmentId || !Number.isSafeInteger(p.body.size) || p.body.size < 1 || p.body.size > 20*1024*1024) || files.reduce((n: number,p: any)=>n+p.body.size,0)>25*1024*1024 || new Set(files.map((p:any)=>p.body.attachmentId)).size!==files.length) throw Error('gmail-mission-attachments-invalid');
  // Reuse the established sender/recipient/DMARC validation with a synthetic
  // attachment only after checking the actual subject and all actual files.
  verifiedEmaMessage({...data,payload:{...data.payload,headers:headers.map((h:any)=>h.name?.toLowerCase()==='subject'?{...h,value:EMA_SUBJECT}:h),parts:[{filename:'validation.mp4',mimeType:'video/mp4',body:{attachmentId:'validation',size:12}}]}}, true);
  return {messageId:data.messageId ?? data.id,subject,missionNumber:subject === "Mission — Nouveaux décors Blacklace Island — transfert Publisher / Metaverse Creator" ? 24 : Number(subject.match(/^Mission #([0-9]+)/)![1]),files:files.map((p:any)=>({id:p.body.attachmentId,size:p.body.size,mimeType:p.mimeType,extension:allowed[p.mimeType]}))};
}

/** Resolve all attachments for an explicitly selected owner mission message.
 * Temporary URLs are not durable storage or proof of import. */
export async function missionStudioSource(execute: (slug: string, args: Record<string, unknown>) => Promise<unknown>, messageId: string, subject: string) {
  if ((!/^Mission #[1-9][0-9]* — .{1,180}$/.test(subject) && subject !== "Mission — Nouveaux décors Blacklace Island — transfert Publisher / Metaverse Creator") || /["\\\r\n]/.test(subject)) throw Error('gmail-source-invalid');
  if (!/^[a-f0-9]{10,32}$/.test(messageId)) throw Error('gmail-source-invalid');
  let source: ReturnType<typeof verifiedMissionMessage> | undefined;
  try {
    const candidate = verifiedMissionMessage(await execute('GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID',{user_id:'me',message_id:messageId,format:'full'}),subject);
    if (candidate.messageId === messageId) source = candidate;
  } catch { /* Sender mailbox IDs may differ; resolve verified recipient copy. */ }
  if (!source) {
    const listing = toolData(await execute('GMAIL_FETCH_EMAILS',{user_id:'me',query:'from:benoitlubert@gmail.com subject:"'+subject+'" has:attachment',max_results:25,ids_only:true}));
    if (!Array.isArray(listing.messages) || listing.nextPageToken || listing.messages.length > 25) throw Error('gmail-studio-source-not-unique');
    const matches: ReturnType<typeof verifiedMissionMessage>[] = [];
    const ids = [...new Set<string>(listing.messages.map((m:any)=>m.messageId ?? m.id))];
    for (const id of ids) {
      if (!/^[a-f0-9]{10,32}$/.test(id)) continue;
      const raw = await execute('GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID',{user_id:'me',message_id:id,format:'full'});
      try {
        const candidate = verifiedMissionMessage(raw,subject);
        if (candidate.messageId === id) matches.push(candidate);
      } catch { /* Not an authenticated exact match. */ }
    }
    if (matches.length !== 1) throw Error(matches.length ? 'gmail-studio-source-not-unique' : 'gmail-studio-source-not-found');
    source = matches[0];
    messageId = source.messageId;
  }
  const attachments = [];
  for (const [index, attachment] of source.files.entries()) {
    const filename = 'mission-'+source.missionNumber+'-'+(index+1)+'.'+attachment.extension;
    const file = toolData(await execute('GMAIL_GET_ATTACHMENT',{user_id:'me',message_id:messageId,attachment_id:attachment.id,file_name:filename}));
    const url = new URL(file.file?.s3url ?? '');
    if (url.protocol !== 'https:' || !/^temp\.[a-f0-9]+\.r2\.cloudflarestorage\.com$/.test(url.hostname) || url.username || url.password || url.port) throw Error('gmail-attachment-host-unexpected');
    attachments.push({...attachment,filename,url:url.href});
  }
  return {contract:'gerard-mission-studio-source-v1',status:'source-located',messageId,missionNumber:source.missionNumber,subject,attachments,publicationEnabled:false};
}

export const BLACKLACE_RELAY_SUBJECT = /^Mission #[1-9][0-9]{0,8} — \[Blacklace\] [^"\\\r\n]{1,140}$/u;
const BLACKLACE_RELAY_QUERY = 'in:inbox newer_than:3d from:benoitlubert@gmail.com to:gerardpoulpefiction@gmail.com subject:Blacklace has:attachment';

/** List only opt-in authenticated missions. Never return body text or attachment URLs. */
export async function discoverBlacklaceMissions(execute: (slug: string, args: Record<string, unknown>) => Promise<unknown>) {
  const listing = toolData(await execute('GMAIL_FETCH_EMAILS', {user_id:'me',query:BLACKLACE_RELAY_QUERY,max_results:20,ids_only:true}));
  if (!Array.isArray(listing.messages) || listing.messages.length>20 || listing.nextPageToken || listing.next_page_token) throw Error('gmail-mission-list-incomplete');
  const ids = [...new Set<string>(listing.messages.map((m:any)=>m?.messageId??m?.id).filter((id:any)=>typeof id==='string'&&/^[a-f0-9]{10,32}$/.test(id)))];
  const candidates: {messageId:string;subject:string;missionNumber:number}[] = [];
  let rejected = 0;
  for (const id of ids.reverse()) {
    const data = toolData(await execute('GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID',{user_id:'me',message_id:id,format:'full'}));
    const subject = data?.payload?.headers?.find((h:any)=>h.name?.toLowerCase()==='subject')?.value;
    if (typeof subject!=='string' || !BLACKLACE_RELAY_SUBJECT.test(subject)) continue;
    try {
      if (!data.labelIds?.includes('INBOX')) throw Error('not-inbox');
      const result = verifiedMissionMessage(data, subject);
      if (result.messageId!==id || result.files.some(f=>!['zip','png','jpg'].includes(f.extension))) throw Error('invalid-mission');
      candidates.push({messageId:id,subject,missionNumber:result.missionNumber});
    } catch { rejected++; }
  }
  return {contract:'gerard-blacklace-mission-list-v1',status:'listed',publicationEnabled:false,candidates,rejected};
}
