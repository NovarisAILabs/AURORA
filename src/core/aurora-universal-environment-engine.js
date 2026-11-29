/**
 * Universal Environment Engine.
 * Models any user-defined operating environment and assembles bounded specialist roles.
 * Missions always use the shared Task Orchestrator and Action Engine.
 */
const TYPES = Object.freeze([
  "personal","business","education","healthcare_admin","research","creative",
  "agriculture","community","government_services","nonprofit","engineering",
  "logistics","hospitality","finance_admin","custom"
]);
const ID = /^[a-z][a-z0-9_.-]{2,63}$/;
const MODES = ["assist","supervised","autonomous_read_only"];
function createAuroraUniversalEnvironmentEngine({ actionEngine, taskOrchestrator, store = null, events = null, now = () => new Date().toISOString() } = {}) {
  if (!actionEngine?.listCapabilities || !taskOrchestrator?.createPlan || !taskOrchestrator?.runPlan) throw new TypeError("Universal Environment Engine requires the shared Action Engine and Task Orchestrator.");
  const environments = new Map(), roles = new Map(), missions = new Map(), adaptations = new Map();
  const pendingWrites = new Set(); let persistenceError = null;
  function persist(recordType, payload) {
    if (!store?.isConfigured?.()) return Promise.resolve({saved:false,mode:"local_only"});
    const task = Promise.resolve().then(() => store.upsert({id:payload.id,recordType,payload}))
      .then(result => { persistenceError=null; return result; })
      .catch(error => { persistenceError=error; throw error; })
      .finally(() => pendingWrites.delete(task));
    pendingWrites.add(task); return task;
  }
  const ready = (async () => {
    if (!store?.isConfigured?.() || !(await store.hasSession?.())) return {mode:"local_only",loaded:0};
    const rows = await store.list(); let loaded=0;
    for (const row of rows) {
      const item=row?.payload; if(!item||typeof item.id!=="string"||!item.id) continue;
      if(row.record_type==="environment"&&typeof item.name==="string"&&typeof item.purpose==="string") environments.set(item.id,Object.freeze(item));
      else if(row.record_type==="role"&&typeof item.environmentId==="string"&&Array.isArray(item.allowedCapabilities)) roles.set(item.id,Object.freeze({...item,allowedCapabilities:Object.freeze([...item.allowedCapabilities])}));
      else if(row.record_type==="mission"&&item.plan&&typeof item.environmentId==="string") missions.set(item.id,Object.freeze(item));
      else if(row.record_type==="adaptation"&&typeof item.environmentId==="string") adaptations.set(item.id,Object.freeze(item));
      else continue;
      loaded++;
    }
    return {mode:"cloud_synced",loaded};
  })().catch(error=>{persistenceError=error;return {mode:"sync_error",loaded:0,error:error.message};});
  async function flush() { await ready; while(pendingWrites.size) await Promise.all([...pendingWrites]); if(persistenceError) throw persistenceError; return {synced:true}; }
  function persistenceStatus(){return {configured:Boolean(store?.isConfigured?.()),pending:pendingWrites.size,error:persistenceError?.message||null};}
  const capabilities = () => new Map(actionEngine.listCapabilities().map(x => [x.id, x]));
  const emit = (type,payload) => { try { events?.publish?.(type,payload,{source:"universal_environment_engine"}); } catch {} };
  function createEnvironment(input={}) {
    const name=String(input.name||"").trim(), purpose=String(input.purpose||"").trim(), type=TYPES.includes(input.type)?input.type:"custom";
    if(name.length<2||name.length>100||purpose.length<10||purpose.length>700) throw new Error("Give this environment a name and a clear purpose (10–700 characters).");
    const id=String(input.id||"environment-"+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36))).toLowerCase();
    if(!ID.test(id)||environments.has(id)) throw new Error("Environment ID is invalid or already exists.");
    const environment=Object.freeze({id,name,purpose,type,context:String(input.context||"").slice(0,2000),createdAt:now(),status:"active",ownerId:String(input.ownerId||"local"),governance:"capability_allowlist_and_explicit_confirmation"});
    environments.set(id,environment); persist("environment",environment); emit("environment.created",{environmentId:id,type}); return environment;
  }
  function listEnvironments(){return [...environments.values()];}
  function createRole(environmentId,input={}) {
    const env=environments.get(String(environmentId)); if(!env) throw new Error("Select an environment first.");
    const name=String(input.name||"").trim(), purpose=String(input.purpose||"").trim(), id=String(input.id||"role-"+Date.now().toString(36)).toLowerCase();
    if(name.length<2||name.length>80||purpose.length<10||purpose.length>500) throw new Error("Role name and purpose are required.");
    if(!ID.test(id)||roles.has(id)) throw new Error("Role ID is invalid or already exists.");
    const allowed=Array.isArray(input.allowedCapabilities)?[...new Set(input.allowedCapabilities.map(String))]:[];
    const known=capabilities(), unknown=allowed.filter(x=>!known.has(x)); if(unknown.length) throw new Error("Unknown capabilities: "+unknown.join(", "));
    const mode=MODES.includes(input.autonomyMode)?input.autonomyMode:"assist";
    const role=Object.freeze({id,environmentId:env.id,name,purpose,allowedCapabilities:Object.freeze(allowed),autonomyMode:mode,status:"active",createdAt:now(),executesArbitraryCode:false});
    roles.set(id,role); persist("role",role); emit("environment.role_created",{environmentId:env.id,roleId:id}); return role;
  }
  function listRoles(environmentId){return [...roles.values()].filter(x=>!environmentId||x.environmentId===String(environmentId)).map(x=>({...x,allowedCapabilities:[...x.allowedCapabilities]}));}
  function createMission(input={}) {
    const env=environments.get(String(input.environmentId)), role=roles.get(String(input.roleId));
    if(!env||!role||role.environmentId!==env.id) throw new Error("Mission environment and assigned specialist must match.");
    const title=String(input.title||"").trim(), outcome=String(input.outcome||title).slice(0,500);
    if(!title||title.length>140||!Array.isArray(input.steps)||input.steps.length<1||input.steps.length>8) throw new Error("A mission needs a title and 1–8 approved capability steps.");
    const known=capabilities();
    for(const step of input.steps){
      const cap=known.get(String(step?.capabilityId||""));
      if(!cap) throw new Error("Mission contains an unavailable capability.");
      if(!role.allowedCapabilities.includes(cap.id)) throw new Error("Specialist is not authorised for capability: "+cap.id);
      if(role.autonomyMode==="autonomous_read_only"&&cap.readOnly!==true) throw new Error("Read-only autonomy only permits explicitly certified read-only capabilities.");
      if(["high","critical"].includes(cap.risk)&&cap.approvalRequired===false) throw new Error("High-risk capabilities must retain mandatory approval.");
    }
    const plan=taskOrchestrator.createPlan({title,summary:outcome,steps:input.steps.map((s,i)=>({id:String(s.id||"step-"+(i+1)),capabilityId:s.capabilityId,input:s.input||{},dependsOn:s.dependsOn||[]}))});
    const mission=Object.freeze({id:plan.id,environmentId:env.id,roleId:role.id,title,outcome,status:"prepared",createdAt:now(),plan,governance:{requiresExplicitRunConfirmation:true,capabilityApprovalsRemainActive:true,arbitraryCodeExecution:false}});
    missions.set(mission.id,mission); persist("mission",mission); emit("environment.mission_prepared",{environmentId:env.id,roleId:role.id,missionId:mission.id}); return mission;
  }
  async function runMission(id,{confirmed=false}={}) {
    const mission=missions.get(String(id)); if(!mission)return {status:"not_found",missionId:String(id)};
    if(confirmed!==true)return {status:"confirmation_required",missionId:mission.id,title:mission.title,stepCount:mission.plan.steps.length};
    const result=await taskOrchestrator.runPlan(mission.plan,{confirmed:true});
    const updated=Object.freeze({...mission,status:result.status||"completed",lastResult:{status:result.status||"unknown",verificationStatus:result.verificationStatus||"not_supplied",completedAt:now()}});
    missions.set(mission.id,updated); persist("mission",updated);
    emit("environment.mission_finished",{environmentId:mission.environmentId,roleId:mission.roleId,missionId:mission.id,status:result.status,verificationStatus:result.verificationStatus});
    return Object.freeze({...result,environmentId:mission.environmentId,roleId:mission.roleId,missionId:mission.id});
  }
  function suggestSpecialists(environmentId) {
    const env=environments.get(String(environmentId)); if(!env)return [];
    const text=(env.type+" "+env.name+" "+env.purpose+" "+(env.context||"")).toLowerCase();
    const catalog=[
      {id:"environment_coordinator",name:"Environment Coordinator",purpose:"Coordinates goals, people, schedules and follow-ups across this environment.",why:"Every environment benefits from a coordination role."},
      {id:"research_analyst",name:"Research Analyst",purpose:"Finds reliable information, compares options and prepares evidence-backed briefs.",match:/research|study|school|education|market|science|project|policy|community/,why:"The environment involves research, learning or evidence gathering."},
      {id:"operations_specialist",name:"Operations Specialist",purpose:"Maps recurring processes, tracks resources and prepares measurable improvement plans.",match:/business|company|school|farm|agri|clinic|hospital|logistic|community|service|operation/,why:"The environment has recurring processes and resources to coordinate."},
      {id:"quality_reviewer",name:"Quality Reviewer",purpose:"Checks work against acceptance criteria and reports gaps before delivery.",match:/build|engineering|creative|design|software|research|production|project|content/,why:"Deliverables need consistent quality checks."},
      {id:"communications_specialist",name:"Communications Specialist",purpose:"Prepares clear updates, announcements and stakeholder communication drafts.",match:/school|business|community|nonprofit|government|customer|team|event/,why:"The environment involves multiple people or stakeholders."},
      {id:"data_analyst",name:"Data and Insights Analyst",purpose:"Organises approved records and produces transparent summaries and trend reports.",match:/business|school|health|farm|agri|research|finance|sales|logistic|project/,why:"The environment can benefit from measurement and reporting."},
      {id:"safety_compliance_reviewer",name:"Safety and Compliance Reviewer",purpose:"Maintains checklists and flags policy, safety or regulatory questions for qualified human review.",match:/health|hospital|clinic|finance|government|school|agri|farm|transport|logistic|legal/,why:"This environment may have important rules or safety constraints."}
    ];
    const existing=new Set(listRoles(environmentId).map(x=>x.name.toLowerCase()));
    return catalog.filter(x=>!x.match||x.match.test(text)).filter(x=>!existing.has(x.name.toLowerCase())).map(({match,...item})=>({...item,environmentId:env.id,permissionsGranted:false,requiresCapabilitySelection:true}));
  }
  function coverage(environmentId) {
    const env=environments.get(String(environmentId)); if(!env)return null;
    const assigned=listRoles(environmentId), all=capabilities(), covered=new Set(assigned.flatMap(x=>x.allowedCapabilities));
    return Object.freeze({environmentId:env.id,type:env.type,roleCount:assigned.length,capabilityCount:all.size,assignedCapabilityCount:covered.size,unassignedCapabilities:[...all.keys()].filter(x=>!covered.has(x)),externalIntegrations:"not_verified",durableStorage:"not_configured",backgroundAutonomy:"not_enabled",status:"foundation_only"});
  }
  function proposeAdaptation(environmentId,input={}) {
    const env=environments.get(String(environmentId)); if(!env)throw new Error("Environment not found.");
    const gap=String(input.gap||"").trim(), proposal=String(input.proposal||"").trim();
    if(gap.length<8||proposal.length<8)throw new Error("Describe the capability gap and proposed improvement.");
    const id="adaptation-"+Date.now().toString(36)+"-"+(adaptations.size+1);
    const item=Object.freeze({id,environmentId:env.id,gap:gap.slice(0,500),proposal:proposal.slice(0,700),status:"pending_review",createdAt:now(),changesCode:false,changesPermissions:false});
    adaptations.set(id,item); persist("adaptation",item); emit("environment.adaptation_proposed",{environmentId:env.id,adaptationId:id}); return item;
  }
  function reviewAdaptation(id,{approved=false,reviewer=""}={}) {
    const item=adaptations.get(String(id)); if(!item)throw new Error("Adaptation proposal not found.");
    if(!String(reviewer).trim())throw new Error("A reviewer is required.");
    const updated=Object.freeze({...item,status:approved?"approved_for_implementation_review":"rejected",reviewer:String(reviewer).slice(0,100),reviewedAt:now()});
    adaptations.set(item.id,updated); persist("adaptation",updated); emit("environment.adaptation_reviewed",{environmentId:item.environmentId,adaptationId:item.id,status:updated.status}); return updated;
  }
  return Object.freeze({types:[...TYPES],autonomyModes:[...MODES],ready,flush,persistenceStatus,createEnvironment,listEnvironments,createRole,listRoles,suggestSpecialists,createMission,runMission,listMissions:id=>[...missions.values()].filter(x=>!id||x.environmentId===String(id)),coverage,proposeAdaptation,reviewAdaptation,listAdaptations:id=>[...adaptations.values()].filter(x=>!id||x.environmentId===String(id)),listCapabilities:()=>[...capabilities().values()].map(x=>({id:x.id,label:x.label||x.id,description:x.description||"",risk:x.risk||"low",readOnly:x.readOnly===true,approvalRequired:x.approvalRequired!==false}))});
}
export { createAuroraUniversalEnvironmentEngine, TYPES as AURORA_ENVIRONMENT_TYPES };
