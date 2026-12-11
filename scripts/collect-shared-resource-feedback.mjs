import {readFile,writeFile,rename} from "node:fs/promises";
import {createHash} from "node:crypto";
import {ingest} from "./shared-resource-feedback.mjs";
const api="https://api.github.com/repos/benoitlub/poulpe-fiction";
async function get(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{"Accept":"application/vnd.github+json","User-Agent":"publisher-resource-curator"}});
 if(!r.ok) throw new Error("GitHub HTTP "+r.status);
 return r.json();
}
const path="docs/shared-resource-feedback.json";
const catalog=JSON.parse(await readFile("docs/shared-resource-catalog.json","utf8"));
let journal=JSON.parse(await readFile(path,"utf8"));
const pinned=await fetch("https://raw.githubusercontent.com/benoitlub/blacklace-publisher-ai/3e0afcbd8d01e000b4a7538e6a12d793857e3984/docs/shared-resource-catalog.json",{signal:AbortSignal.timeout(20000)});
if(!pinned.ok) throw new Error("Catalog unavailable");
const hash=createHash("sha256").update(Buffer.from(await pinned.arrayBuffer())).digest("hex");
const runs=await get(api+"/actions/workflows/local-brain.yml/runs?branch=main&status=success&per_page=20");
for(const run of runs.workflow_runs){
 if(!["schedule","workflow_dispatch"].includes(run.event) || run.head_branch!=="main" || run.conclusion!=="success") continue;
 const provenance="https://github.com/benoitlub/poulpe-fiction/actions/runs/"+run.id;
 if(journal.receipts.some(r=>r.provenance===provenance)) continue;
 const file=await get(api+"/contents/state/shared-resource-receipts/"+run.id+".json?ref=main");
 if(file.encoding!=="base64" || file.size>65536) throw new Error("Invalid receipt file");
 const receipt=JSON.parse(Buffer.from(file.content,"base64").toString("utf8"));
 if(receipt.catalogSha256!==hash) throw new Error("Catalog mismatch");
 const next=ingest(catalog,journal,receipt,provenance);
 if(next!==journal){
  next.receipts.at(-1).verification="successful-run-and-catalog-matched";
  journal=next;
 }
}
await writeFile(path+".tmp",JSON.stringify(journal,null,2)+"\n");
await rename(path+".tmp",path);
