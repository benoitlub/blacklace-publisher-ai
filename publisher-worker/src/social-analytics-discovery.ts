/** Bounded, read-only inventory for the existing social analytics capability. */
export async function discoverSocialAnalytics<A extends {toolkitSlug:string}, T>(deps: {
  accounts: (signal: AbortSignal) => Promise<A[]>;
  tools: (toolkit: string, signal: AbortSignal) => Promise<T[]>;
  active: (a:A) => boolean;
  matches: (t:T) => unknown | null;
  timeoutMs?: number;
}) {
  const signal = AbortSignal.timeout(deps.timeoutMs ?? 8000);
  const bounded = <V>(fn:()=>Promise<V>): Promise<V> => new Promise((resolve,reject)=>{
    if(signal.aborted){reject(signal.reason);return;}
    const abort=()=>reject(signal.reason);
    signal.addEventListener("abort",abort,{once:true});
    Promise.resolve().then(fn).then(resolve,reject).finally(()=>signal.removeEventListener("abort",abort));
  });
  const reason = (error: unknown) => {
    const status = (error as {status?:number})?.status;
    if (status === 401 || status === 403) return "COMPOSIO_AUTHORIZATION_FAILED";
    if (status === 429) return "COMPOSIO_RATE_LIMITED";
    if (signal.aborted || (error as {name?:string})?.name === "TimeoutError") return "COMPOSIO_TIMEOUT";
    return "COMPOSIO_DISCOVERY_UNAVAILABLE";
  };
  let accounts: A[];
  try { accounts = await bounded(()=>deps.accounts(signal)); }
  catch(error) { return {matches:[], failures:[{toolkit:"accounts",reason:reason(error)}], complete:false}; }
  // This mission concerns social-media metrics: skip unrelated inventories.
  const toolkits = [...new Set(accounts.filter(deps.active).map(a=>a.toolkitSlug))]
      .filter(slug=>/^(?:metricool|facebook|instagram|meta|youtube|tiktok|buffer)(?:-|$)|^mcp-metricool$/.test(slug));
  const failures: {toolkit:string;reason:string}[] = [];
  const matches: unknown[] = [];
  // Sequential requests and a single absolute deadline prevent a fan-out or
  // a fresh timeout for each page. Prioritize the existing Metricool route.
  toolkits.sort((a,b)=>Number(b.includes("metricool"))-Number(a.includes("metricool")));
  for(const toolkit of toolkits){
    try {
      const tools=await bounded(()=>deps.tools(toolkit,signal));
      for(const tool of tools){const pack=deps.matches(tool);if(pack)matches.push(pack);}
    } catch(error){
      const failure=reason(error);
      failures.push({toolkit,reason:failure});
      if(signal.aborted || failure==="COMPOSIO_RATE_LIMITED" || failure==="COMPOSIO_AUTHORIZATION_FAILED") {
        for(const skipped of toolkits.slice(toolkits.indexOf(toolkit)+1)) failures.push({toolkit:skipped,reason:failure});
        break;
      }
    }
  }
  return {matches, failures, complete: failures.length===0};
}
