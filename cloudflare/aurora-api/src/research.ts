interface ResearchEnv {
  [key: string]: string | undefined;
  AURORA_EXA_ENABLED?: string; AURORA_EXA_MCP_URL?: string;
  CLOUDFLARE_ACCOUNT_ID?: string; CLOUDFLARE_API_TOKEN?: string; AURORA_CLOUDFLARE_BROWSER_ENABLED?: string;
  AURORA_ALLOWED_ORIGIN?: string;
}
const MCP_VERSION = '2025-03-26';
const TIMEOUT = 10000;
const MAX_TEXT = 7000;
type SearchIntentKind = "current_events" | "science" | "software" | "comparison" | "general";
type SearchPlan = { intent: SearchIntentKind; topic: string; queries: string[]; freshness: "current" | "evergreen" };

const SEARCH_STOPWORDS = new Set([
 "a","an","the","is","are","was","were","be","been","to","of","for","in","on","at","by","with","from","and","or","but",
 "about","what","which","who","when","where","why","how","tell","me","please","can","you","could","would","should",
 "do","does","did","explain","research","search","find","look","up","online","web","internet","latest","current","recent",
 "today","now","this","that","these","those","it","its","their","them","give","show","need","want","some","more","information","details","something","pic","picture","photo","image"
]);
function searchTopic(query: string, context = ""): string {
 const value = String(query || "").trim();
 const followUp = /\b(it|its|they|them|their|there|that|those|what about|and)\b/i.test(value);
 const source = followUp && context.trim() ? context.slice(-500) + " " + value : value;
 const tokens = source.toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) || [];
 const topic = tokens.filter(token => !SEARCH_STOPWORDS.has(token)).join(" ").trim();
 return (topic || value).slice(0, 140);
}
export function shouldSearchWeb(query: string, context = ""): boolean {
 const value = String(query || "").trim();
 if (value.length < 3 || /^(hi|hello|hey|thanks|thank you|ok|okay|yes|yep|yeah|no|nah|sure|got it)[!. ]*$/i.test(value)) return false;
 const explicit = /https?:\/\/|\b(search|research|investigate|browse|look up|find online|on the internet|online sources|sources for|latest|current|recent|today|right now|this week|breaking|headlines|news about|price today|current price|release notes|official documentation|compare sources|fact check|verify)\b/i.test(value);
 const followUp = /\b(what about|and|also|how about|why|when|where|which|its|their|those|that)\b/i.test(value);
 const previousSearch = /\b(search|research|investigate|browse|latest|current|online|web)\b/i.test(context);
 // Short descriptive replies (for example, “An amoeba”) often complete a research request
 // after the assistant asks the user to clarify or name the subject. Keep them
 // attached to the recent search context, but do not search simple acknowledgements.
 const contextualContinuation = previousSearch && value.length <= 100;
 return explicit || (previousSearch && (followUp || contextualContinuation));
}
export function planSearchIntent(query: string, context = ""): SearchPlan {
 const raw=String(query||"").trim().replace(/\s+/g," ").slice(0,500);
 const topic=searchTopic(raw,context), value=(raw+" "+context).toLowerCase();
 const current=/\b(latest|current|recent|today|right now|this week|breaking|news|price|release|202[5-9])\b/i.test(value);
 let intent:SearchIntentKind="general";
 if(/\b(news|headlines|breaking|election|announcement|today|latest update)\b/i.test(value))intent="current_events";
 else if(/\b(amoeba|amoebae|biology|biological|cell|cells|organism|organisms|microbe|microbes|bacteria|bacterium|science|scientific|microscopy|physics|chemistry|anatomy|ecology|species|habitat|reproduction)\b/i.test(value))intent="science";
 else if(/\b(api|sdk|documentation|docs|framework|library|software|programming|javascript|typescript|python|cloudflare|supabase|github)\b/i.test(value))intent="software";
 else if(/\b(compare|versus|vs\.?|difference|better|pros and cons|alternatives)\b/i.test(raw))intent="comparison";
 const queries:string[]=[];
 const add=(q:string)=>{const clean=q.trim().replace(/\s+/g," ");if(clean.length>2&&!queries.includes(clean))queries.push(clean.slice(0,220));};
 if(intent==="current_events"){add(raw);add(topic+" official latest update 2026");add(topic+" recent developments reliable sources");}
 else if(intent==="science"){add(raw);add(topic+" scientific explanation structure function characteristics");add(topic+" habitat classification evidence authoritative biology source");}
 else if(intent==="software"){add(raw);add(topic+" official documentation");add(topic+" latest release changelog compatibility");}
 else if(intent==="comparison"){add(raw);add(topic+" evidence based comparison key differences");}
 else {add(raw);add(topic+" reliable sources overview key facts");}
 return {intent,topic,queries:queries.slice(0,3),freshness:current?"current":"evergreen"};
}

function json(body: unknown, headers: Headers, status = 200): Response {
  headers.set('Content-Type','application/json; charset=utf-8'); headers.set('Cache-Control','no-store');
  return new Response(JSON.stringify(body),{status,headers});
}
function cors(request:Request,env:ResearchEnv):Headers {
  const origin=request.headers.get('Origin')||'';
  const configured=(env.AURORA_ALLOWED_ORIGIN||'').split(',').map(v=>v.trim().replace(/\/+$/,'')).filter(Boolean);
  const allowed=new Set(['https://localhost','http://localhost','capacitor://localhost','ionic://localhost','https://aurora-ten-gold.vercel.app',...configured]);
  let preview=false; try { const u=new URL(origin); preview=u.protocol==='https:' && /^aurora-[a-z0-9-]+-smart-bm\.vercel\.app$/i.test(u.hostname); } catch {}
  const h=new Headers({'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization, apikey, x-client-info','Access-Control-Max-Age':'86400','Cache-Control':'no-store'});
  const sameOrigin=origin===new URL(request.url).origin;
  if(origin&&(sameOrigin||allowed.has(origin)||preview))h.set('Access-Control-Allow-Origin',origin); return h;
}
function safeUrl(raw:string):string|null {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    if (host.includes(':')) return null; // Reject IPv6 literals, including loopback and IPv4-mapped forms.
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
        host === 'metadata.google.internal') return null;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
      const octets = host.split('.').map(Number);
      if (octets.some(value => value < 0 || value > 255)) return null;
      const [a, b, c] = octets;
      if (a === 0 || a === 10 || a === 127 || a >= 224 ||
          (a === 100 && b >= 64 && b <= 127) ||
          (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && (b === 0 || b === 168)) ||
          (a === 192 && b === 0 && c === 2) ||
          (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
          (a === 203 && b === 0 && c === 113)) return null;
    }
    return u.href;
  } catch {
    return null;
  }
}
async function parseMcp(response:Response):Promise<any>{
  if(!response.ok)throw new Error('Research connector HTTP '+response.status);
  const body=await response.text(); if(!body)return null;
  if(response.headers.get('content-type')?.includes('text/event-stream')||body.startsWith('event:')||body.startsWith('data:')){
    for(const event of body.split(/\r?\n\r?\n/)){const data=event.split(/\r?\n/).filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trim()).join('\n');if(data&&data!=='[DONE]'){try{return JSON.parse(data)}catch{}}} return null;
  } return JSON.parse(body);
}
async function exaSearch(query:string,env:ResearchEnv):Promise<any|null>{
  if(env.AURORA_EXA_ENABLED!=='true')return null;
  const endpoint=env.AURORA_EXA_MCP_URL||'https://mcp.exa.ai/mcp'; let sid='';let id=0;
  const rpc=async(method:string,params:Record<string,unknown>={})=>{
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream',...(sid?{'Mcp-Session-Id':sid}:{})},body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params}),signal:AbortSignal.timeout(TIMEOUT)});
    sid=r.headers.get('mcp-session-id')||sid;const p=await parseMcp(r);if(p?.error)throw new Error('Exa MCP request failed');return p?.result??null;
  };
  await rpc('initialize',{protocolVersion:MCP_VERSION,capabilities:{},clientInfo:{name:'AURORA Cloudflare',version:'1.0.0'}});
  const notice=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream',...(sid?{'Mcp-Session-Id':sid}:{})},body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized',params:{}}),signal:AbortSignal.timeout(TIMEOUT)});
  if(!notice.ok&&notice.status!==202)throw new Error('Exa MCP initialization failed');sid=notice.headers.get('mcp-session-id')||sid;
  const list=await rpc('tools/list'),tools=Array.isArray(list?.tools)?list.tools:[];
  const tool=tools.find((t:any)=>/search|research/i.test(String(t?.name||'')+' '+String(t?.description||''))&&t?.annotations?.destructiveHint!==true&&t?.annotations?.readOnlyHint!==false);
  if(!tool)return null;const schema=tool.inputSchema||{},props=schema.properties||{},args:Record<string,unknown>={};
  for(const key of Object.keys(props)){if(/query|search.?term|prompt|question|input/i.test(key))args[key]=query;else if(/limit|max.?results|num.?results/i.test(key))args[key]=5;}
  if((schema.required||[]).some((key:string)=>!(key in args)))return null;
  const result=await rpc('tools/call',{name:tool.name,arguments:args});if(result?.isError)throw new Error('Exa search failed');
  const parts=Array.isArray(result?.content)?result.content:[],text=parts.filter((p:any)=>p?.type==='text'&&typeof p.text==='string').map((p:any)=>p.text).join('\n').slice(0,MAX_TEXT);
  return text?{source:'Exa MCP',results:[{title:'Exa research results',url:'',snippet:text}]}:null;
}
async function fallbackSearch(query:string):Promise<any|null>{
  const jobs=[
    (async()=>{
      const response=await fetch('https://html.duckduckgo.com/html/?q='+encodeURIComponent(query),{
        headers:{'User-Agent':'Mozilla/5.0 (compatible; AURORA/1.0)','Accept':'text/html'},
        signal:AbortSignal.timeout(6500)
      });
      if(!response.ok)throw new Error('DuckDuckGo HTTP '+response.status);
      const html=await response.text(),results:any[]=[];
      const re=/<a[^>]+class=["'][^"']*result__a[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while((match=re.exec(html))&&results.length<8){
        const title=match[2].replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
        const tail=html.slice(re.lastIndex,re.lastIndex+1800);
        const snippetMatch=tail.match(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div)>/i);
        const snippet=snippetMatch?snippetMatch[1].replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim():'';
        let target='';
        try{const url=new URL(match[1],'https://duckduckgo.com');target=url.searchParams.get('uddg')||url.href;target=safeUrl(target)||'';}catch{}
        if(target&&title&&!results.some(item=>item.url===target))results.push({title,url:target,snippet,provider:'DuckDuckGo'});
      }
      if(!results.length)throw new Error('DuckDuckGo returned no parseable results');
      return results;
    })(),
    (async()=>{
      const response=await fetch('https://www.bing.com/search?q='+encodeURIComponent(query),{
        headers:{'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36','Accept':'text/html,application/xhtml+xml'},
        signal:AbortSignal.timeout(6500)
      });
      if(!response.ok)throw new Error('Bing HTTP '+response.status);
      const html=await response.text(),results:any[]=[];
      const blocks=/<li class=["']b_algo["'][^>]*>([\s\S]*?)<\/li>/gi;
      let match;
      while((match=blocks.exec(html))&&results.length<8){
        const link=match[1].match(/<h2[^>]*>\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
        if(!link)continue;
        const url=safeUrl(link[1]);
        const title=link[2].replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
        const snippetMatch=match[1].match(/<p[^>]*>([\s\S]*?)<\/p>/i);
        const snippet=snippetMatch?snippetMatch[1].replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim():'';
        if(url&&title&&!results.some(item=>item.url===url))results.push({title,url,snippet,provider:'Bing'});
      }
      if(!results.length)throw new Error('Bing returned no parseable results');
      return results;
    })()
  ];
  const settled=await Promise.allSettled(jobs);
  const results:any[]=[];
  for(const item of settled)if(item.status==='fulfilled')for(const row of item.value)if(!results.some(existing=>existing.url===row.url))results.push(row);
  if(!results.length)throw new Error('DuckDuckGo and Bing returned no usable results');
  return {source:'Web search',results:results.slice(0,10)};
}
async function readPage(url:string,env:ResearchEnv):Promise<any|null>{
  if(!env.CLOUDFLARE_ACCOUNT_ID||!env.CLOUDFLARE_API_TOKEN||env.AURORA_CLOUDFLARE_BROWSER_ENABLED==='false')return null;
  const endpoint='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+'/browser-run/markdown';
  const r=await fetch(endpoint,{method:'POST',headers:{'Authorization':'Bearer '+env.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({url}),signal:AbortSignal.timeout(16000)});
  if(!r.ok)throw new Error('Cloudflare page reader HTTP '+r.status);const p:any=await r.json();
  const md=typeof p?.result==='string'?p.result:typeof p?.result?.markdown==='string'?p.result.markdown:typeof p?.markdown==='string'?p.markdown:'';
  return md.trim()?{source:'Cloudflare Browser Run',results:[{title:url,url,snippet:md.slice(0,MAX_TEXT)}]}:null;
}
export async function handleResearch(request:Request,env:ResearchEnv):Promise<Response>{
  const h=cors(request,env),origin=request.headers.get('Origin')||'';
  if(origin&&!h.has('Access-Control-Allow-Origin'))return json({error:'Origin not allowed.'},h,403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:h});
  if(request.method!=='GET'&&request.method!=='POST'){h.set('Allow','GET, POST');return json({error:'Use GET or POST.'},h,405)}
  let input:any={};if(request.method==='GET'){const u=new URL(request.url);input={query:u.searchParams.get('q')||'',url:u.searchParams.get('url')||''}}else input=await request.json().catch(()=>({}));
  const query=typeof input?.query==='string'?input.query.trim().slice(0,240):'',raw=typeof input?.url==='string'?input.url:'',url=raw?safeUrl(raw):null;
  if(raw&&!url)return json({error:'Only public HTTP or HTTPS webpage URLs can be read.'},h,400);
  if(query.length<2&&!url)return json({error:'Provide a search query or a public webpage URL.'},h,400);
  const context=typeof input?.context==='string'?input.context.trim().slice(-1800):'';
  const plan=planSearchIntent(query,context);
  const failures:string[]=[];
  if(url){try{const page=await readPage(url,env);if(page)return json({query,plan,source:page.source,results:page.results},h)}catch(e:any){failures.push(String(e?.message||'Browser reader unavailable').slice(0,120))}}
  if(query.length>=2){
    if(env.AURORA_EXA_ENABLED==='true'){
      try{const exa=await exaSearch(plan.queries[0]||query,env);if(exa)return json({query,plan,...exa},h)}
      catch(e:any){failures.push(String(e?.message||'Search provider unavailable').slice(0,120))}
    }
    const settled=await Promise.allSettled(plan.queries.map(term=>fallbackSearch(term)));
    const merged:any[]=[];
    for(const item of settled){
      if(item.status==='rejected'){failures.push(String((item.reason as any)?.message||'Search provider unavailable').slice(0,120));continue;}
      if(!item.value)continue;
      for(const result of item.value.results||[])if(!merged.some(existing=>existing.url===result.url))merged.push(result);
    }
    if(merged.length){
      const ranked=merged.map(item=>{
        const text=(item.title+' '+item.snippet).toLowerCase();
        const terms=plan.topic.toLowerCase().split(/\s+/).filter(Boolean);
        const score=terms.length?terms.filter(term=>text.includes(term)).length/terms.length:0;
        return {...item,relevanceScore:score};
      }).sort((a,b)=>b.relevanceScore-a.relevanceScore).slice(0,8);
      return json({query,plan,source:'Web search',results:ranked},h);
    }
  }
  return json({error:'Live web search did not return usable results.',plan,providersTried:failures},h,502);
}
