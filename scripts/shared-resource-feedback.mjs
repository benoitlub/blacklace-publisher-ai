import {readFile,writeFile,rename} from "node:fs/promises";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
export function ingest(catalog,journal,receipt,provenance){
 if(catalog.version!==1 || journal.version!==1 || !Array.isArray(journal.receipts)) throw new Error("Invalid state");
 const resource=catalog.resources.find(r=>r.id===receipt.resourceId);
 if(receipt.version!==1 || !resource || !resource.capabilities.includes(receipt.capability) || receipt.status!=="completed" || receipt.mode!=="isolated-catalog-pilot" || receipt.published!==false || !/^[a-f0-9]{64}$/.test(receipt.catalogSha256) || !Number.isFinite(Date.parse(receipt.createdAt))) throw new Error("Invalid receipt");
 const result=receipt.result;
 if(!result || !Number.isFinite(result.seconds) || result.seconds<0 || !result.output || typeof result.output!=="object" || result.finish_reason==="length") throw new Error("Invalid result");
 if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(provenance)) throw new Error("Run reference required");
 const id=createHash("sha256").update(JSON.stringify([provenance,receipt.resourceId,receipt.capability,receipt.catalogSha256])).digest("hex");
 if(journal.receipts.some(r=>r.id===id)) return journal;
 return {version:1,receipts:[...journal.receipts,{id,resourceId:resource.id,capability:receipt.capability,createdAt:receipt.createdAt,seconds:result.seconds,provenance,catalogSha256:receipt.catalogSha256,verification:"reported-not-independently-verified",status:"reported-success"}]};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const [receiptPath,provenance]=process.argv.slice(2);
 const path="docs/shared-resource-feedback.json";
 const read=async p=>JSON.parse(await readFile(p,"utf8"));
 const next=ingest(await read("docs/shared-resource-catalog.json"),await read(path),await read(receiptPath),provenance);
 await writeFile(path+".tmp",JSON.stringify(next,null,2)+"\n");await rename(path+".tmp",path);
}
