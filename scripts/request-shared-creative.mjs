// Model-neutral private creative job relay. No automatic dispatch or publication.
import {readFile} from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';
const id=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(s);
const validSHA=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const roles={'geometry.sculta':['script'],'geometry.sculta-finished':['script'],'geometry.finish-pbr':['model'],'scene.material-pass':['image','recipe'],'geometry.audio-sculpture':['audio'],'geometry.pointcloud':['image','depth']};
const origins=new Set(['metaverse-creator','poulpe-fiction','blacklace-publisher-ai','sub-rosa','triangle-studio']);
const extensions={script:'sculta',audio:'wav',image:'(?:png|jpe?g|webp)',depth:'bin',model:'glb',recipe:'json',...Object.fromEntries(Array.from({length:8},(_,i)=>['mask-'+i,'png']))};
const required=['contract','id','origin','capability','visibility','publicationEnabled','maxPaidSpend','inputs'];
const check=(x,m)=>{if(!x)throw Error(m)};
export function plan(job){
 check(job&&typeof job==='object'&&!Array.isArray(job)&&Object.keys(job).length===required.length&&Object.keys(job).every(k=>required.includes(k)),'invalid request');
 check(job.contract==='shared-creative-geometry-v1'&&id(job.id)&&origins.has(job.origin)&&Object.hasOwn(roles,job.capability)&&job.visibility==='private'&&job.publicationEnabled===false&&job.maxPaidSpend===0,'private zero-cost request required');
 const expected=[...roles[job.capability]];
 if(job.capability==='scene.material-pass'){check(Array.isArray(job.inputs)&&job.inputs.length>=3&&job.inputs.length<=10,'one to eight masks required');for(let i=0;i<job.inputs.length-2;i++)expected.push('mask-'+i)}
 check(Array.isArray(job.inputs)&&job.inputs.length===expected.length&&new Set(job.inputs.map(i=>i?.role)).size===job.inputs.length,'inputs required');
 for(const i of job.inputs){
  check(i&&Object.keys(i).length===3&&['role','path','sha256'].every(k=>Object.hasOwn(i,k))&&expected.includes(i.role)&&validSHA(i.sha256)&&typeof i.path==='string'&&new RegExp('^studio/creative-inputs/'+job.id+'/[A-Za-z0-9_-]+\\.'+extensions[i.role]+'$','i').test(i.path),'invalid scoped input');
 }
 return {id:job.id,relative:'studio/creative-jobs/'+job.id+'.json',payload:job};
}
export async function submit(job,env=process.env,request=fetch){
 const p=plan(job);const repo='benoitlub/metaverse-creator';const token=env.METAVERSE_CREATOR_PUSH_TOKEN;
 check(token,'existing authorized private Metaverse access required');
 const base='https://api.github.com/repos/'+repo;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'};
 const opts={headers,redirect:'error',signal:AbortSignal.timeout(20000)};
 const response=await request(base,opts);check(response.ok,'repository unavailable');const m=await response.json();check(m.private===true&&m.full_name===repo&&m.default_branch==='main','private target required');
 // Each input must already have been staged with permission. The runner verifies
 // its SHA against the request before generation; this is only a queue receipt.
 for(const i of job.inputs){const f=await request(base+'/contents/'+i.path+'?ref=main',opts);check(f.ok,'authorized input not staged');}
 const url=base+'/contents/'+p.relative;const payload=JSON.stringify(p.payload,null,2)+'\n';const old=await request(url+'?ref=main',opts);
 if(old.ok){const content=await old.json();check(content.encoding==='base64'&&Buffer.from(content.content,'base64').toString('utf8')===payload,'job id conflict');return {status:'already-submitted',id:p.id,outputVerified:false};}
 check(old.status===404,'queue status unavailable');
 const added=await request(url,{...opts,method:'PUT',body:JSON.stringify({message:'Queue explicit private geometry job '+p.id,content:Buffer.from(payload).toString('base64'),branch:'main'})});
 check(added.status===201,'private request not created');
 return {status:'submitted',id:p.id,outputVerified:false,dispatchRequired:true};
}
export async function dispatch(job,env=process.env,request=fetch){
 const result=await submit(job,env,request);
 const base='https://api.github.com/repos/benoitlub/metaverse-creator';
 const r=await request(base+'/actions/workflows/shared-creative-geometry.yml/dispatches',{method:'POST',headers:{Authorization:'Bearer '+env.METAVERSE_CREATOR_PUSH_TOKEN,Accept:'application/vnd.github+json','Content-Type':'application/json'},body:JSON.stringify({ref:'main',inputs:{'job-id':result.id}}),redirect:'error',signal:AbortSignal.timeout(20000)});
 check(r.status===204,'automatic execution unavailable; request remains queued for authorized manual dispatch');
 return {...result,status:'dispatched',dispatchRequired:false,outputVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [f,flag]=process.argv.slice(2);check(f&&[undefined,'--submit','--dispatch'].includes(flag),'Usage: request-shared-creative JOB.json [--submit|--dispatch]');const j=JSON.parse(await readFile(f,'utf8'));console.log(JSON.stringify(flag==='--dispatch'?await dispatch(j):flag==='--submit'?await submit(j):{status:'validated-not-submitted',id:plan(j).id,outputVerified:false}));}
