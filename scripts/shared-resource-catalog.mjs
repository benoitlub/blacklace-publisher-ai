import {readFile} from "node:fs/promises";
export function recommend(catalog, capabilities) {
  if(catalog.version!==1 || !Array.isArray(capabilities) || !capabilities.length) throw new Error("Invalid query");
  return catalog.resources.filter(r=>capabilities.every(c=>r.capabilities.includes(c)))
    .map(r=>({...r,advisory:true,executionAuthorized:false}))
    .sort((a,b)=>Number(b.status==="tested")-Number(a.status==="tested") || a.id.localeCompare(b.id));
}
if(process.argv[1] && import.meta.url===new URL("file://"+process.argv[1]).href){
 const catalog=JSON.parse(await readFile(new URL("../docs/shared-resource-catalog.json",import.meta.url),"utf8"));
 console.log(JSON.stringify({version:1,resources:recommend(catalog,process.argv.slice(2))},null,2));
}
