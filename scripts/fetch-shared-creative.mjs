// Read only the immutable private result branch with the existing contents token.
// No Actions permission, no upload, no public artifact.
import {mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import path from 'node:path';import {pathToFileURL} from 'node:url';
const sha=b=>createHash('sha256').update(b).digest('hex');
const isId=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(s);
const safe=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,100}$/.test(s);
const check=(x,m)=>{if(!x)throw Error(m)};
export async function fetchResult(id,out,env=process.env,request=fetch){
 check(isId(id),'Invalid job id');const token=env.METAVERSE_CREATOR_PUSH_TOKEN;check(token,'Existing authorized private contents route required');
 const repo='benoitlub/metaverse-creator',base='https://api.github.com/repos/'+repo;
 const auth={Authorization:'Bearer '+token};const opt={headers:{...auth,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(20000)};
 const meta=await request(base,opt);check(meta.ok,'Private repo unavailable');const m=await meta.json();check(m.full_name===repo&&m.private===true,'Private repo required');
 const ref='creative-results/'+id,prefix='studio/creative-results/'+id+'/';
 const refQuery='?ref='+encodeURIComponent(ref);
 async function raw(name,max){
  check(safe(name),'Invalid output filename');
  const r=await request(base+'/contents/'+prefix+name+refQuery,{...opt,headers:{...auth,Accept:'application/vnd.github.raw+json'}});
  check(r.ok,'Private result is not yet available or not authorized');
  const announced=Number(r.headers?.get('content-length'));check(!announced||announced<=max,'Output too large');
  const b=Buffer.from(await r.arrayBuffer());check(b.length>0&&b.length<=max,'Invalid file size');return b;
 }
 const rd=await raw('delivery.json',65536),rr=await raw('receipt.json',262144);
 const d=JSON.parse(rd.toString('utf8')),r=JSON.parse(rr.toString('utf8'));
 check(d.contract==='private-creative-return-v1'&&d.id===id&&d.visibility==='private'&&!d.publicationEnabled&&d.receiptSha256===sha(rr),'Invalid return receipt');
 check(r.id===id&&r.contract==='shared-creative-geometry-v1'&&r.visibility==='private'&&r.publicationEnabled===false&&r.maxPaidSpend===0&&r.outputVerified===true&&Array.isArray(r.files)&&r.files.length>0&&r.files.length<=30,'Invalid verified result');
 const entries=new Map();let total=0;
 for(const f of r.files){check(safe(f.file)&&!entries.has(f.file)&&!['delivery.json','receipt.json'].includes(f.file)&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=8000000&&typeof f.sha256==='string'&&/^[a-f0-9]{64}$/.test(f.sha256),'Invalid file descriptor');const b=await raw(f.file,8000000);total+=b.length;check(total<=30000000&&b.length===f.size&&sha(b)===f.sha256,'File SHA256 mismatch');if(f.file.endsWith('.glb'))check(b.length>12&&b.toString('ascii',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Invalid GLB');entries.set(f.file,b)}
 check([...entries.keys()].some(n=>n.endsWith('.glb')||n==='motion-preview.webp'),'No real creative output');
 await mkdir(out,{recursive:false});for(const [n,b] of entries)await writeFile(path.join(out,n),b,{flag:'wx'});await writeFile(path.join(out,'receipt.json'),rr,{flag:'wx'});await writeFile(path.join(out,'delivery.json'),rd,{flag:'wx'});
 return {id,status:'received-and-verified',outputVerified:true,files:entries.size,visibility:'private'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [id,out]=process.argv.slice(2);check(id&&out,'Usage: fetch-shared-creative JOB_ID NEW_OUTPUT_DIRECTORY');console.log(JSON.stringify(await fetchResult(id,out)))}
