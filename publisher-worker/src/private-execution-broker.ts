import catalog from "../../docs/shared-resource-catalog.json";

type Transport = {fetch(request: Request): Promise<Response>};
const reply = (data: unknown, status=200) => Response.json(data, {status, headers:{"cache-control":"no-store"}});
export function recommendPrivateText() {
  return catalog.resources.filter(r=>r.status==="tested" && r.capabilities.includes("text.generate") && r.cost.incrementalApiCostEur===0).sort((a,b)=>a.id.localeCompare(b.id))[0];
}
async function matches(provided:string,expected:string) {
  if(expected.length<32)return false;
  const encoder=new TextEncoder();
  const a=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(provided)));
  const b=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode("Bearer "+expected)));
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
// Single-client pilot. No public catalog entry grants execution permission.
// Input remains outside the public Octopus mission journal.
export async function brokerPrivateExecution(request:Request, deps:{clientToken:string;queueToken:string;octopus?:Transport}) {
  if(!await matches(request.headers.get("authorization")??"",deps.clientToken))return reply({error:"unauthorized"},401);
  if(!deps.octopus||deps.queueToken.length<32||deps.clientToken===deps.queueToken)return reply({error:"unavailable"},503);
  const path=new URL(request.url).pathname;
  const collection=path==="/api/shared-resources/private-text/jobs";
  const id=/^\/api\/shared-resources\/private-text\/jobs\/([0-9a-f-]{36})$/.exec(path)?.[1];
  const method=request.method;
  if(!(collection&&method==="POST")&&!(id&&["GET","DELETE"].includes(method)))return reply({error:"not_found"},404);
  const resource=recommendPrivateText();
  if(!resource)return reply({error:"no_tested_resource"},503);
  let body:string|undefined;
  if(collection){
    const reader=request.body?.getReader();
    if(!reader)return reply({error:"invalid_input"},400);
    let bytes=0;const chunks:Uint8Array[]=[];
    while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>12000){await reader.cancel();return reply({error:"too_large"},413);}chunks.push(value);}
    const raw=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
    let input:unknown;
    try{input=JSON.parse(new TextDecoder().decode(raw)).input;}catch{return reply({error:"invalid_input"},400);}
    if(typeof input!=="string"||!input.trim()||input.length>2000)return reply({error:"invalid_input"},400);
    body=JSON.stringify({capability:"text.generate",input});
  }
  try{
    const response=await deps.octopus.fetch(new Request("https://octopus.internal/execution-queue/jobs"+(id?"/"+id:""),{method,headers:{"authorization":"Bearer "+deps.queueToken,"content-type":"application/json"},...(body?{body}:{})}));
    const data=await response.json() as Record<string,unknown>;
    return reply({...data,...(response.ok?{recommendedResource:resource.id,executionVerified:false}:{})},response.status);
  }catch{return reply({error:"queue_unavailable"},503);}
}
