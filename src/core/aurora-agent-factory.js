/**
 * AURORA Adaptive Agent Factory.
 * Builds declarative agent profiles, evaluates their contracts, and only
 * publishes after explicit approval. It never generates or executes code.
 */
const KEY = "aurora-agent-factory-v1";
const SAFE_ID = /^[a-z][a-z0-9_.-]{2,48}$/;
const MAX_RECORDS = 80;
const ROLE_TEMPLATES = Object.freeze([
  { id:"research", name:"Research Specialist", role:"research", description:"Finds and compares trustworthy information and prepares evidence-backed briefs." },
  { id:"operations", name:"Operations Coordinator", role:"productivity", description:"Organises recurring tasks, checklists, records and operational follow-ups." },
  { id:"customer_support", name:"Customer Support Assistant", role:"writing", description:"Classifies customer enquiries and prepares accurate response drafts for review." },
  { id:"document", name:"Document Specialist", role:"writing", description:"Creates structured reports, proposals, study notes and document drafts." },
  { id:"learning_coach", name:"Learning Coach", role:"learning", description:"Builds learning plans, practice activities and progress reviews." },
  { id:"quality_assurance", name:"Quality Assurance Agent", role:"security", description:"Checks deliverables against acceptance criteria and reports gaps." },
  { id:"project_coordinator", name:"Project Coordinator", role:"planning", description:"Breaks projects into milestones, dependencies and reviewable work packages." }
]);
function safeText(value, max) { return String(value == null ? "" : value).replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0,max); }
function makeId(value) { return safeText(value,49).toLowerCase().replace(/[^a-z0-9_.-]+/g,"_").replace(/^[^a-z]+/,"agent_").slice(0,49); }
function createAuroraAgentFactory({ registry, storage = globalThis.localStorage, now = () => Date.now(), minimumSamples = 3 } = {}) {
  if (!registry || typeof registry.createCustom !== "function" || typeof registry.list !== "function") throw new Error("Agent registry is required.");
  const read = () => { try { const raw=storage?.getItem(KEY); const value=raw?JSON.parse(raw):{drafts:[],reviews:[],signals:[]}; return value&&Array.isArray(value.drafts)&&Array.isArray(value.reviews)&&Array.isArray(value.signals)?value:{drafts:[],reviews:[],signals:[]}; } catch { return {drafts:[],reviews:[],signals:[]}; } };
  const write = value => { if (!storage?.setItem) throw new Error("Agent Factory storage is unavailable."); storage.setItem(KEY,JSON.stringify({drafts:value.drafts.slice(-MAX_RECORDS),reviews:value.reviews.slice(-MAX_RECORDS),signals:value.signals.slice(-MAX_RECORDS)})); };
  function createDraft(input = {}) {
    const state=read(), name=safeText(input.name,80), description=safeText(input.description,500), role=safeText(input.role||"general",60);
    const id=makeId(input.id||name);
    if (!name || description.length<20) throw new Error("Give the agent a name and at least 20 characters describing its responsibility.");
    if (!SAFE_ID.test(id)) throw new Error("Agent ID is invalid.");
    if (registry.list().some(agent=>agent.id===id) || state.drafts.some(draft=>draft.id===id && draft.status!=="published")) throw new Error("An agent or draft with this ID already exists.");
    const draft={id,name,description,role,version:1,status:"draft",createdAt:new Date(now()).toISOString(),source:"user_or_factory",permissions:[],executesCode:false};
    state.drafts.push(draft); write(state); return Object.freeze({...draft});
  }
  function evaluate(id) {
    const state=read(), draft=state.drafts.find(item=>item.id===String(id));
    if (!draft) return {passed:false,score:0,checks:[{id:"exists",passed:false,detail:"Draft not found."}]};
    const checks=[
      {id:"identity",passed:SAFE_ID.test(draft.id)&&draft.name.length>0,detail:"Agent has a valid identity."},
      {id:"purpose",passed:draft.description.length>=20&&draft.description.length<=500,detail:"Agent purpose is specific and bounded."},
      {id:"role",passed:["research","productivity","writing","learning","security","planning","general","development","browser","device","memory","knowledge","automation"].includes(draft.role),detail:"Agent uses a supported role."},
      {id:"permissions",passed:Array.isArray(draft.permissions)&&draft.permissions.length===0,detail:"No permissions are silently granted."},
      {id:"code_boundary",passed:draft.executesCode===false,detail:"Agent cannot upload or execute arbitrary code."},
      {id:"uniqueness",passed:!registry.list().some(agent=>agent.id===draft.id),detail:"Agent ID is not already registered."}
    ];
    const passed=checks.every(item=>item.passed);
    return Object.freeze({passed,score:Math.round(checks.filter(item=>item.passed).length/checks.length*100),checks});
  }
  function publish(id,{approved=false}={}) {
    if (approved!==true) throw Object.assign(new Error("Explicit approval is required before publishing an agent."),{code:"APPROVAL_REQUIRED"});
    const state=read(), index=state.drafts.findIndex(item=>item.id===String(id));
    if (index<0) throw new Error("Agent draft not found.");
    const draft=state.drafts[index], evaluation=evaluate(id);
    if (!evaluation.passed) throw Object.assign(new Error("Agent did not pass its safety and quality checks."),{code:"AGENT_EVALUATION_FAILED",evaluation});
    const created=registry.createCustom({id:draft.id,name:draft.name,role:draft.role,description:draft.description},{approved:true});
    state.drafts[index]={...draft,status:"published",publishedAt:new Date(now()).toISOString(),evaluationScore:evaluation.score};
    write(state);
    return Object.freeze({agent:created,evaluation});
  }
  function recordOutcome(signal={}) {
    const state=read(), category=safeText(signal.category||"general",48), outcome=["success","partial","failure","user_correction"].includes(signal.outcome)?signal.outcome:"partial";
    state.signals.push({category,outcome,at:new Date(now()).toISOString()}); write(state);
    return {recorded:true};
  }
  function runDailyReview() {
    const state=read(), grouped=new Map();
    for (const signal of state.signals) { const item=grouped.get(signal.category)||{samples:0,failures:0,corrections:0}; item.samples++; if(signal.outcome==="failure")item.failures++; if(signal.outcome==="user_correction")item.corrections++; grouped.set(signal.category,item); }
    const suggestions=[];
    for (const [category,stats] of grouped) if(stats.samples>=minimumSamples && (stats.failures+stats.corrections)/stats.samples>=0.34) suggestions.push({category,samples:stats.samples,issue:"Repeated failures or user corrections",recommendation:"Review the matching agent's instructions, tool coverage and evaluation cases before releasing an update."});
    if (!suggestions.length) suggestions.push({category:"platform",samples:state.signals.length,issue:"No sufficiently large quality signal",recommendation:"Collect privacy-safe outcome feedback. Do not infer user needs from private message contents."});
    const review={id:"review-"+now(),at:new Date(now()).toISOString(),suggestions,automaticPublication:false};
    state.reviews.push(review); write(state); return Object.freeze(review);
  }
  function listDrafts(){return read().drafts.map(item=>({...item}));}
  function listReviews(){return read().reviews.slice().reverse().map(item=>({...item,suggestions:item.suggestions.map(x=>({...x}))}));}
  function templates(){return ROLE_TEMPLATES.map(item=>({...item}));}
  return Object.freeze({createDraft,evaluate,publish,recordOutcome,runDailyReview,listDrafts,listReviews,templates});
}
export { createAuroraAgentFactory, ROLE_TEMPLATES as AURORA_AGENT_TEMPLATES };
