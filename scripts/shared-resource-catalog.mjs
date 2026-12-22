import {readFile} from "node:fs/promises";
export function recommend(catalog, capabilities, journal={receipts:[]}) {
  if(catalog.version!==1 || !Array.isArray(capabilities) || !capabilities.length) throw new Error("Invalid query");
  return catalog.resources.filter(r=>capabilities.every(c=>r.capabilities.includes(c)))
    .map(r=>{
      const seen=new Set();
      const evidence=(journal.receipts??[]).filter(e=>{
        if(e.resourceId!==r.id || !capabilities.includes(e.capability) || e.verification!=="successful-run-and-catalog-matched" || e.status!=="reported-success" || !Number.isFinite(e.seconds) || e.seconds<0 || !e.provenance || seen.has(e.provenance)) return false;
        seen.add(e.provenance);return true;
      });
      const coverage=capabilities.filter(c=>evidence.some(e=>e.capability===c)).length;
      return {...r,advisory:true,executionAuthorized:false,experience:{successfulRuns:evidence.length,coveredCapabilities:coverage,meanSeconds:evidence.length?evidence.reduce((s,e)=>s+e.seconds,0)/evidence.length:null,qualityEvaluated:false}};
    })
    .sort((a,b)=>Number(b.status==="tested")-Number(a.status==="tested") || b.experience.coveredCapabilities-a.experience.coveredCapabilities || a.id.localeCompare(b.id));
}
if(process.argv[1] && import.meta.url===new URL("file://"+process.argv[1]).href){
 const catalog=JSON.parse(await readFile(new URL("../docs/shared-resource-catalog.json",import.meta.url),"utf8"));
 const journal=JSON.parse(await readFile(new URL("../docs/shared-resource-feedback.json",import.meta.url),"utf8"));
 console.log(JSON.stringify({version:1,resources:recommend(catalog,process.argv.slice(2),journal)},null,2));
}
