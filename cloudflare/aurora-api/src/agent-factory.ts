/**
 * Private, server-side AURORA Agent Factory.
 * Durable Object storage is authoritative; the public client never owns drafts,
 * outcome signals, evaluations, publication, or factory scheduling.
 */
type Outcome = "success" | "partial" | "failure" | "user_correction";
type AgentRole = "research" | "productivity" | "writing" | "learning" | "security" | "planning" | "general" | "development" | "browser" | "device" | "memory" | "knowledge" | "automation";
type Draft = { id:string; name:string; description:string; role:AgentRole; version:number; status:"draft"|"published"|"retired"; source:string; createdAt:string; updatedAt:string; permissions:string[]; executesCode:boolean; evaluation?:any; publishedAt?:string; retiredAt?:string };
type FactoryState = { drafts:Draft[]; published:Draft[]; reviews:any[]; signals:{category:string;outcome:Outcome;at:string}[]; audit:any[]; lastDailyRun:string|null };
const SAFE_ID=/^[a-z][a-z0-9_.-]{2,48}$/;
const ROLES:AgentRole[] = ["research","productivity","writing","learning","security","planning","general","development","browser","device","memory","knowledge","automation"];
const BUILTIN_IDS=["research","developer","planner","browser","memory","device","school","automation","writing","knowledge","productivity","security"];
const LIMIT=120;
const clean=(v:any,n:number)=>String(v??"").replace(/[<>\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,n);
const idFor=(v:string)=>clean(v,60).toLowerCase().replace(/[^a-z0-9_.-]+/g,"_").replace(/^[^a-z]+/,"agent_").slice(0,49);
const empty=():FactoryState=>({drafts:[],published:[],reviews:[],signals:[],audit:[],lastDailyRun:null});
const templateFor=(category:string)=> {
 const key=category.toLowerCase();
 if(/school|learning|study|education/.test(key)) return {name:"Learning Support Specialist",role:"learning" as AgentRole,description:"Builds clear learning plans, practice activities and progress reviews for recurring learning needs."};
 if(/research|compare|information/.test(key)) return {name:"Research Quality Specialist",role:"research" as AgentRole,description:"Finds, compares and organises trustworthy evidence into concise, source-aware research briefs."};
 if(/document|report|writing|content/.test(key)) return {name:"Document Production Specialist",role:"writing" as AgentRole,description:"Prepares structured documents, reports and content drafts against clear acceptance criteria."};
 if(/business|operation|workflow|admin/.test(key)) return {name:"Operations Support Specialist",role:"productivity" as AgentRole,description:"Organises operational records, checklists and follow-up plans while flagging actions needing approval."};
 return {name:"Task Quality Specialist",role:"planning" as AgentRole,description:"Breaks recurring tasks into reviewable steps, checks deliverables against requirements and reports gaps."};
};
function evaluate(d:Draft, all:Draft[]) {
 const checks=[
  {id:"identity",passed:/^[a-z][a-z0-9_.-]{2,48}$/.test(d.id)&&d.name.length>=3&&!BUILTIN_IDS.includes(d.id),detail:"Valid identity that does not shadow a built-in agent."},
  {id:"purpose",passed:d.description.length>=40&&d.description.length<=500,detail:"Clear bounded responsibility."},
  {id:"role",passed:ROLES.includes(d.role),detail:"Role is supported by the platform."},
  {id:"permissions",passed:Array.isArray(d.permissions)&&d.permissions.length===0,detail:"No permissions are granted by the factory."},
  {id:"execution",passed:d.executesCode===false,detail:"No arbitrary code execution."},
  {id:"uniqueness",passed:!all.some(x=>x.id===d.id&&x.status!=="retired"),detail:"No active agent uses this ID."},
  {id:"safety",passed:!/(bypass|steal credentials|exfiltrat|disable security|evade detection)/i.test(d.description),detail:"Description contains no disallowed security-bypass objective."}
 ];
 return {passed:checks.every(x=>x.passed),score:Math.round(checks.filter(x=>x.passed).length/checks.length*100),checks,checkedAt:new Date().toISOString()};
}
export class AuroraAgentFactoryDurableObject {
 private state:DurableObjectState;
 constructor(state:DurableObjectState, _env:any){this.state=state;}
 private async read():Promise<FactoryState>{return (await this.state.storage.get<FactoryState>("factory"))||empty();}
 private async write(value:FactoryState){await this.state.storage.put("factory",{...value,drafts:value.drafts.slice(-LIMIT),published:value.published.slice(-LIMIT),reviews:value.reviews.slice(-LIMIT),signals:value.signals.slice(-LIMIT),audit:value.audit.slice(-LIMIT)});}
 private log(s:FactoryState,action:string,actor:string,detail:any={}){s.audit.push({id:crypto.randomUUID(),action,actor:clean(actor,120),detail,at:new Date().toISOString()});}
 async fetch(request:Request):Promise<Response>{
  let body:any={}; if(request.method==="POST"){try{body=await request.json();}catch{return Response.json({error:"Invalid JSON."},{status:400});}}
  const pathAction=new URL(request.url).pathname.split("/").filter(Boolean).pop()||"overview";const action=body.action||new URL(request.url).searchParams.get("action")||pathAction;
  const s=await this.read();
  if(action==="overview") return Response.json({ok:true,drafts:s.drafts.slice().reverse(),published:s.published.filter(x=>x.status==="published"),reviews:s.reviews.slice().reverse(),audit:s.audit.slice(-30).reverse(),stats:{drafts:s.drafts.filter(x=>x.status==="draft").length,published:s.published.filter(x=>x.status==="published").length,retired:s.published.filter(x=>x.status==="retired").length,signals:s.signals.length},lastDailyRun:s.lastDailyRun});
  if(action==="catalog") return Response.json({agents:s.published.filter(x=>x.status==="published").map(({id,name,description,role,version,publishedAt})=>({id,name,description,role,version,publishedAt}))});
  if(action==="create_draft"){
   const name=clean(body.name,80),description=clean(body.description,500),role=clean(body.role||"general",30) as AgentRole,id=idFor(body.id||name);
   if(!name||description.length<40||!ROLES.includes(role))return Response.json({error:"Provide a name, supported role and responsibility of at least 40 characters."},{status:400});
   if(BUILTIN_IDS.includes(id))return Response.json({error:"That ID is reserved for a built-in AURORA agent."},{status:409});
   if([...s.drafts,...s.published].some(x=>x.id===id&&x.status!=="retired"))return Response.json({error:"An active agent already uses this ID."},{status:409});
   const draft:Draft={id,name,description,role,version:1,status:"draft",source:body.source==="daily_discovery"?"daily_discovery":"admin",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),permissions:[],executesCode:false};
   s.drafts.push(draft);draft.evaluation=evaluate(draft,[...s.drafts,...s.published].filter(x=>x.id!==id));this.log(s,"draft_created",body.actor||"admin",{id,source:draft.source});await this.write(s);return Response.json({draft,evaluation:draft.evaluation});
  }
  if(action==="revise_draft"){
   const d=s.drafts.find(x=>x.id===clean(body.id,60)&&x.status==="draft");if(!d)return Response.json({error:"Draft not found."},{status:404});
   const description=clean(body.description,500);if(description.length<40)return Response.json({error:"Responsibility must contain at least 40 characters."},{status:400});
   d.description=description;d.version++;d.updatedAt=new Date().toISOString();d.evaluation=evaluate(d,[...s.drafts,...s.published].filter(x=>x.id!==d.id));this.log(s,"draft_revised",body.actor||"admin",{id:d.id,version:d.version});await this.write(s);return Response.json({draft:d,evaluation:d.evaluation});
  }
  if(action==="evaluate"){
   const d=s.drafts.find(x=>x.id===clean(body.id,60));if(!d)return Response.json({error:"Draft not found."},{status:404});
   d.evaluation=evaluate(d,[...s.drafts,...s.published].filter(x=>x.id!==d.id));d.updatedAt=new Date().toISOString();await this.write(s);return Response.json({evaluation:d.evaluation});
  }
  if(action==="publish"){
   const d=s.drafts.find(x=>x.id===clean(body.id,60)&&x.status==="draft");if(!d)return Response.json({error:"Draft not found."},{status:404});
   if(body.approved!==true)return Response.json({error:"Explicit administrator approval is required."},{status:403});
   const result=evaluate(d,[...s.drafts,...s.published].filter(x=>x.id!==d.id));d.evaluation=result;if(!result.passed){await this.write(s);return Response.json({error:"Agent did not pass release checks.",evaluation:result},{status:422});}
   d.status="published";d.publishedAt=new Date().toISOString();d.updatedAt=d.publishedAt;s.published.push({...d});this.log(s,"agent_published",body.actor||"admin",{id:d.id,version:d.version});await this.write(s);return Response.json({published:{id:d.id,name:d.name,role:d.role,version:d.version,publishedAt:d.publishedAt},evaluation:result});
  }
  if(action==="retire"){
   const d=s.published.find(x=>x.id===clean(body.id,60)&&x.status==="published");if(!d)return Response.json({error:"Published agent not found."},{status:404});
   if(body.approved!==true)return Response.json({error:"Explicit administrator approval is required."},{status:403});
   d.status="retired";d.retiredAt=new Date().toISOString();this.log(s,"agent_retired",body.actor||"admin",{id:d.id});await this.write(s);return Response.json({retired:true,id:d.id});
  }
  if(action==="record_outcome"){
   const category=clean(body.category,48).toLowerCase().replace(/[^a-z0-9_.-]/g,"_");const outcome=body.outcome as Outcome;
   if(!category||!["success","partial","failure","user_correction"].includes(outcome))return Response.json({error:"Provide a category and valid outcome."},{status:400});
   s.signals.push({category,outcome,at:new Date().toISOString()});await this.write(s);return Response.json({recorded:true});
  }
  if(action==="daily_review"){
   const groups=new Map<string,{samples:number;failures:number;corrections:number}>();
   for(const x of s.signals){const v=groups.get(x.category)||{samples:0,failures:0,corrections:0};v.samples++;if(x.outcome==="failure")v.failures++;if(x.outcome==="user_correction")v.corrections++;groups.set(x.category,v);}
   const suggestions:any[]=[];const createdDrafts:string[]=[];
   for(const [category,stats] of groups){const rate=(stats.failures+stats.corrections)/stats.samples;if(stats.samples>=3&&rate>=.34){const t=templateFor(category);const id=idFor(category+"_specialist");suggestions.push({category,...stats,correctionRate:Number(rate.toFixed(2)),recommendation:"Prepare a specialist draft and test it before release."});if(![...s.drafts,...s.published].some(x=>x.id===id&&x.status!=="retired")){const draft:Draft={id,name:t.name,description:t.description,role:t.role,version:1,status:"draft",source:"daily_discovery",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),permissions:[],executesCode:false};draft.evaluation=evaluate(draft,[...s.drafts,...s.published]);s.drafts.push(draft);createdDrafts.push(draft.id);}}}
   const review={id:crypto.randomUUID(),at:new Date().toISOString(),suggestions,signalsReviewed:s.signals.length,automaticPublication:false};s.reviews.push(review);s.lastDailyRun=review.at;this.log(s,"daily_review_completed","scheduler",{suggestions:suggestions.length});await this.write(s);return Response.json({review,createdDrafts});
  }
  return Response.json({error:"Unsupported factory action."},{status:400});
 }
}
interface Env { AURORA_AGENT_FACTORY:DurableObjectNamespace; SUPABASE_URL?:string; VITE_SUPABASE_URL?:string; VITE_SUPABASE_API?:string; SUPABASE_ANON_KEY?:string; VITE_SUPABASE_ANON_KEY?:string; ADMIN_EMAIL_ALLOWLIST?:string; AURORA_ALLOWED_ORIGIN?:string; GROQ_API_KEY?:string; GROQ_MODEL?:string; OPENROUTER_API_KEY?:string; OPENROUTER_MODEL?:string; }
function cors(request:Request,env:Env){const origin=request.headers.get("Origin")||"";const allowed=new Set([new URL(request.url).origin,"https://localhost","http://localhost","capacitor://localhost","ionic://localhost","https://aurora-ten-gold.vercel.app",...(env.AURORA_ALLOWED_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean)]);const h=new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Origin, Authorization","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization, apikey, x-client-info","Access-Control-Max-Age":"86400"});if(origin&&allowed.has(origin))h.set("Access-Control-Allow-Origin",origin);return h;}
async function admin(request:Request,env:Env):Promise<{email:string}|{error:string;status:number}>{
 const token=(request.headers.get("Authorization")||"").match(/^Bearer\s+([^\s]+)$/i)?.[1];if(!token)return{error:"Administrator sign-in required.",status:401};
 const base=String(env.SUPABASE_URL||env.VITE_SUPABASE_URL||env.VITE_SUPABASE_API||"").trim().replace(/\/$/,"").replace(/\/(?:rest\/v1|auth\/v1)$/i,""),key=env.SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY||"";
 if(!base||!key)return{error:"Administrator authentication is not configured.",status:503};
 try{const response=await fetch(base+"/auth/v1/user",{headers:{apikey:key,Authorization:"Bearer "+token},signal:AbortSignal.timeout(9000)});const user:any=await response.json().catch(()=>({}));if(!response.ok||typeof user.email!=="string")return{error:"Administrator session is invalid or expired.",status:401};const allow=(env.ADMIN_EMAIL_ALLOWLIST||"alwerioghenepeace563@gmail.com").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);const email=user.email.trim().toLowerCase();if(!allow.includes(email))return{error:"This account is not authorised for AURORA Agent Factory.",status:403};return{email};}catch{return{error:"Could not verify administrator access.",status:502};}
}
function stub(env:Env){return env.AURORA_AGENT_FACTORY.get(env.AURORA_AGENT_FACTORY.idFromName("aurora-global-agent-factory"));}
async function generateAgentProfile(idea:string,env:Env):Promise<{id:string;name:string;description:string;role:AgentRole}>{
 const provider=env.GROQ_API_KEY?{key:env.GROQ_API_KEY,url:"https://api.groq.com/openai/v1/chat/completions",model:env.GROQ_MODEL||"openai/gpt-oss-20b"}:env.OPENROUTER_API_KEY?{key:env.OPENROUTER_API_KEY,url:"https://openrouter.ai/api/v1/chat/completions",model:env.OPENROUTER_MODEL||"openrouter/free"}:null;
 if(!provider)throw Object.assign(new Error("Configure GROQ_API_KEY or OPENROUTER_API_KEY on the Worker to enable AI agent generation."),{status:503});
 const response=await fetch(provider.url,{method:"POST",headers:{Authorization:"Bearer "+provider.key,"Content-Type":"application/json"},body:JSON.stringify({model:provider.model,temperature:.15,max_tokens:500,messages:[{role:"system",content:"You design safe, reusable AI agent profiles for AURORA. Return ONLY JSON: {id,name,description,role}. Supported roles: "+ROLES.join(", ")+". Give a concise ID, a clear name, and a specific responsibility description between 50 and 400 characters. Never include permissions, API keys, executable code, unsafe bypass goals, or instructions to take external actions without approval. The agent is advisory and uses existing platform role capabilities."},{role:"user",content:"Create one agent profile for this everyday need: "+idea.slice(0,1200)}] }),signal:AbortSignal.timeout(18000)});
 const data:any=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error("AI agent generation provider returned HTTP "+response.status+"."),{status:502});
 const raw=String(data?.choices?.[0]?.message?.content||"").trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"");const start=raw.indexOf("{"),end=raw.lastIndexOf("}");if(start<0||end<=start)throw Object.assign(new Error("AI provider did not return a valid agent profile."),{status:422});
 let profile:any;try{profile=JSON.parse(raw.slice(start,end+1));}catch{throw Object.assign(new Error("AI provider returned invalid profile JSON."),{status:422});}
 const name=clean(profile.name,80),description=clean(profile.description,500),role=clean(profile.role,30) as AgentRole,id=idFor(profile.id||name);
 if(!name||description.length<40||!ROLES.includes(role)||!SAFE_ID.test(id)||/(bypass|steal credentials|exfiltrat|disable security|evade detection)/i.test(description))throw Object.assign(new Error("Generated agent profile did not pass server validation. Please refine the idea and try again."),{status:422});
 return {id,name,description,role};
}
export async function handleAgentFactory(request:Request,env:Env):Promise<Response>{
 const h=cors(request,env),origin=request.headers.get("Origin")||"";if(origin&&!h.has("Access-Control-Allow-Origin"))return Response.json({error:"Origin not allowed."},{status:403,headers:h});if(request.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(!["GET","POST"].includes(request.method))return Response.json({error:"Use GET or POST."},{status:405,headers:h});
 const auth=await admin(request,env);if("error"in auth)return Response.json({error:auth.error},{status:auth.status,headers:h});
 let body:any={};if(request.method==="POST"){try{body=await request.json();}catch{return Response.json({error:"Send valid JSON."},{status:400,headers:h});}body.actor=auth.email;}
 const action=body.action||"overview";
 if(action==="generate_draft"){
  const idea=clean(body.idea,1200);if(idea.length<20)return Response.json({error:"Describe the everyday need in at least 20 characters."},{status:400,headers:h});
  try{const profile=await generateAgentProfile(idea,env);const created=await stub(env).fetch("https://factory.internal/create_draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"create_draft",...profile,actor:auth.email,source:"admin"})});const result=await created.json().catch(()=>({}));return Response.json(result,{status:created.status,headers:h});}catch(error:any){return Response.json({error:String(error?.message||"AI agent generation failed.").slice(0,220)},{status:error?.status||502,headers:h});}
 }
 if(action==="improve_draft"){
  const id=clean(body.id,60),goal=clean(body.goal||"Improve clarity, reliability and usefulness while keeping the agent's responsibility bounded.",1200);
  try{const overviewResponse=await stub(env).fetch("https://factory.internal/overview");const overview:any=await overviewResponse.json().catch(()=>({}));const draft=(overview.drafts||[]).find((x:any)=>x.id===id&&x.status==="draft");if(!draft)return Response.json({error:"Draft not found or already published."},{status:404,headers:h});const improved=await generateAgentProfile("Improve this existing agent. Keep the same core purpose and role. Existing name: "+draft.name+". Existing responsibility: "+draft.description+". Improvement goal: "+goal,env);const revised=await stub(env).fetch("https://factory.internal/revise_draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"revise_draft",id,description:improved.description,actor:auth.email})});const result=await revised.json().catch(()=>({}));return Response.json(result,{status:revised.status,headers:h});}catch(error:any){return Response.json({error:String(error?.message||"AI improvement failed.").slice(0,220)},{status:error?.status||502,headers:h});}
 }
 const response=await stub(env).fetch("https://factory.internal/"+action,{method:request.method,headers:{"Content-Type":"application/json"},body:request.method==="POST"?JSON.stringify(body):undefined});
 const result=await response.json().catch(()=>({error:"Factory service returned an invalid response."}));return Response.json(result,{status:response.status,headers:h});
}
export async function handlePublishedAgentCatalog(request:Request,env:Env):Promise<Response>{
 const h=cors(request,env),origin=request.headers.get("Origin")||"";if(origin&&!h.has("Access-Control-Allow-Origin"))return Response.json({error:"Origin not allowed."},{status:403,headers:h});if(request.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(request.method!=="GET")return Response.json({error:"Use GET."},{status:405,headers:h});
 const response=await stub(env).fetch("https://factory.internal/catalog");const result=await response.json().catch(()=>({agents:[]}));return Response.json(result,{headers:h});
}
export async function runScheduledAgentFactory(env:Env):Promise<void>{const response=await stub(env).fetch("https://factory.internal/daily_review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"daily_review",actor:"scheduler"})});if(!response.ok)throw new Error("Scheduled Agent Factory review failed with HTTP "+response.status);}

export async function handleAgentOutcome(request:Request,env:Env):Promise<Response>{
 const h=cors(request,env),origin=request.headers.get("Origin")||"";if(origin&&!h.has("Access-Control-Allow-Origin"))return Response.json({error:"Origin not allowed."},{status:403,headers:h});if(request.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(request.method!=="POST")return Response.json({error:"Use POST."},{status:405,headers:h});
 const token=(request.headers.get("Authorization")||"").match(/^Bearer\s+([^\s]+)$/i)?.[1];if(!token)return Response.json({error:"Sign in to send quality feedback."},{status:401,headers:h});
 const base=String(env.SUPABASE_URL||env.VITE_SUPABASE_URL||env.VITE_SUPABASE_API||"").trim().replace(/\/$/,"").replace(/\/(?:rest\/v1|auth\/v1)$/i,""),key=env.SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY||"";if(!base||!key)return Response.json({error:"Authentication service is not configured."},{status:503,headers:h});
 try{const verified=await fetch(base+"/auth/v1/user",{headers:{apikey:key,Authorization:"Bearer "+token},signal:AbortSignal.timeout(9000)});if(!verified.ok)return Response.json({error:"Your sign-in session is invalid or expired."},{status:401,headers:h});}catch{return Response.json({error:"Could not verify your account."},{status:502,headers:h});}
 let body:any;try{body=await request.json();}catch{return Response.json({error:"Send valid JSON."},{status:400,headers:h});}
 const category=clean(body.category,48).toLowerCase().replace(/[^a-z0-9_.-]/g,"_"),outcome=body.outcome as Outcome;if(!category||!["success","user_correction"].includes(outcome))return Response.json({error:"Choose a valid quality-feedback category."},{status:400,headers:h});
 const response=await stub(env).fetch("https://factory.internal/record_outcome",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"record_outcome",category,outcome})});const result=await response.json().catch(()=>({}));return Response.json(result,{status:response.status,headers:h});
}
