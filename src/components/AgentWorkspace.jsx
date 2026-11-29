import { useEffect, useMemo, useState } from "react";
import { Activity, Bot, Brain, Check, ChevronRight, Clock3, FlaskConical, GitBranch, Layers3, Plus, Radio, Search, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime";
import { auroraApiUrl } from "../lib/aurora-native";
import DeveloperWorkspace from "./DeveloperWorkspace.jsx";
import CapabilityLab from "./CapabilityLab.jsx";

const panel = { border:"1px solid rgba(255,255,255,.12)", borderRadius:18, padding:16, background:"rgba(255,255,255,.045)" };
const muted = { color:"var(--muted,#9eabc0)", fontSize:12, lineHeight:1.55 };
const action = { border:0, borderRadius:11, padding:"10px 14px", color:"#fff", background:"linear-gradient(120deg,#36bddb,#8173e8)", fontWeight:700, cursor:"pointer" };
const field = { width:"100%", boxSizing:"border-box", border:"1px solid rgba(255,255,255,.14)", borderRadius:11, padding:"11px 12px", background:"rgba(0,0,0,.18)", color:"inherit", outline:"none" };

export default function AgentWorkspace({accessToken=""}) {
 const [tab,setTab]=useState("agents");
 const [selected,setSelected]=useState(["research","planner"]);
 const [request,setRequest]=useState("");
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState(null);
 const [feedback,setFeedback]=useState("");
 const [catalogVersion,setCatalogVersion]=useState(0);
 const [error,setError]=useState("");
 const [custom,setCustom]=useState({id:"",name:"",role:"general",description:""});
 const [memoryScope,setMemoryScope]=useState("user");
 const [memoryOwner,setMemoryOwner]=useState("user");
 const [memoryQuery,setMemoryQuery]=useState("");
 const [memoryDraft,setMemoryDraft]=useState("");
 const [memoryResults,setMemoryResults]=useState([]);
 const [notice,setNotice]=useState("");
 const [environmentName,setEnvironmentName]=useState("");
 const [environmentPurpose,setEnvironmentPurpose]=useState("");
 const [environmentType,setEnvironmentType]=useState("custom");
 const [environmentContext,setEnvironmentContext]=useState("");
 const [environmentId,setEnvironmentId]=useState("");
 const [roleName,setRoleName]=useState("");
 const [rolePurpose,setRolePurpose]=useState("");
 const [roleCapabilities,setRoleCapabilities]=useState([]);
 const [roleId,setRoleId]=useState("");
 const [missionTitle,setMissionTitle]=useState("");
 const [missionOutcome,setMissionOutcome]=useState("");
 const [missionCapability,setMissionCapability]=useState("");
 const [adaptationGap,setAdaptationGap]=useState("");
 const [adaptationProposal,setAdaptationProposal]=useState("");
 const environmentEngine=auroraRuntime.environments;
 const environmentList=useMemo(()=>environmentEngine.listEnvironments(),[tab,notice]);
 const environmentRoles=useMemo(()=>environmentEngine.listRoles(environmentId),[tab,notice,environmentId]);
 const environmentCapabilities=useMemo(()=>environmentEngine.listCapabilities(),[tab]);
 const environmentMissions=useMemo(()=>environmentEngine.listMissions(environmentId),[tab,notice,environmentId]);
 const environmentCoverage=useMemo(()=>environmentId?environmentEngine.coverage(environmentId):null,[tab,notice,environmentId]);
 const environmentSuggestions=useMemo(()=>environmentId?environmentEngine.suggestSpecialists(environmentId):[],[tab,notice,environmentId]);
 useEffect(()=>{let active=true;environmentEngine.ready.then(result=>{if(!active)return;if(result.mode==="cloud_synced"){setError("");setNotice("Cloud environments synced for this signed-in account.");}else if(result.mode==="sync_error"){setError("Environment cloud sync failed: "+result.error+" Apply the Supabase environment migration if it has not been run.");}else{setNotice("Environment workspace ready. Sign in and configure cloud storage to sync across devices.");}});return()=>{active=false;};},[]);
 const agents=useMemo(()=>auroraRuntime.agents.list(),[tab,notice,result,catalogVersion]);
 const workflows=useMemo(()=>auroraRuntime.workflowControl.list(),[tab]);
 const tasks=useMemo(()=>auroraRuntime.taskJournal.list().slice(0,12),[tab,result]);
 const mcpServers=useMemo(()=>auroraRuntime.mcpRegistry.list(),[tab]);
 const integrationCatalog=useMemo(()=>auroraRuntime.integrationCatalog(),[tab]);
 const memories=useMemo(()=>auroraRuntime.agentMemory.list({scope:memoryScope,ownerId:memoryOwner}),[tab,memoryScope,memoryOwner,notice]);
 useEffect(()=>{let alive=true;(async()=>{try{const response=await fetch(auroraApiUrl("/api/agents/catalog"),{cache:"no-store"});if(!response.ok)return;const data=await response.json();if(!alive)return;const published=Array.isArray(data.agents)?data.agents:[];const ids=published.map(x=>x.id).filter(Boolean);let previous=[];try{previous=JSON.parse(localStorage.getItem("aurora-server-agent-ids")||"[]");}catch{}for(const id of previous)if(!ids.includes(id))auroraRuntime.agents.remove(id);const roleTarget={research:"research",productivity:"productivity",writing:"writing",learning:"school",security:"security",planning:"planner",general:"planner",development:"developer",browser:"browser",device:"device",memory:"memory",knowledge:"knowledge",automation:"automation"};for(const item of published){if(!item?.id||!item?.name||!item?.description)continue;try{if(!auroraRuntime.agents.get(item.id))auroraRuntime.agents.createCustom({id:item.id,name:item.name,role:item.role,description:item.description},{approved:true});const target=roleTarget[item.role]||"planner";auroraRuntime.agents.registerExecutor(item.id,(input,context)=>auroraRuntime.agents.run(target,input,context));}catch{}}try{localStorage.setItem("aurora-server-agent-ids",JSON.stringify(ids));}catch{}setCatalogVersion(v=>v+1);}catch{}})();return()=>{alive=false;};},[]);

 function toggleAgent(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):old.length<3?[...old,id]:old);}
 async function collaborate(e){
  e.preventDefault(); if(!request.trim()||!selected.length||busy)return;
  setBusy(true);setError("");setResult(null);
  try{const output=await auroraRuntime.agentOrchestrator.collaborate({request:request.trim(),agentIds:selected});setResult(output);}
  catch(err){setError(err?.message||"Agent collaboration could not start.");}
  finally{setBusy(false);}
 }
 async function sendFeedback(outcome){try{const response=await fetch(auroraApiUrl("/api/agents/outcome"),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({category:selected[0]||"general",outcome})});if(!response.ok)throw new Error("Feedback could not be saved.");setFeedback(outcome==="success"?"Thanks — this helps improve AURORA agents.":"Thanks — this helps AURORA identify where agents need improvement.");}catch(err){setError(err?.message||"Could not send feedback.");}}
 function createAgent(e){
  e.preventDefault();setError("");setNotice("");
  try{auroraRuntime.agents.createCustom(custom,{approved:true});setCustom({id:"",name:"",role:"general",description:""});setNotice("Custom agent saved. It is a declarative assistant profile and does not execute uploaded code.");}
  catch(err){setError(err?.message||"Could not create this agent.");}
 }
 function searchMemory(e){
  e.preventDefault();setMemoryResults(memoryQuery.trim()?auroraRuntime.agentMemory.search(memoryQuery.trim(),{scope:memoryScope,ownerId:memoryOwner,limit:12}):memories);
 }
 function saveMemory(e){
  e.preventDefault();if(!memoryDraft.trim())return;
  try{auroraRuntime.agentMemory.save({scope:memoryScope,ownerId:memoryOwner,title:"Agent workspace note",content:memoryDraft.trim(),approved:true});setMemoryDraft("");setNotice("Memory saved in the selected scope.");setMemoryResults([]);}
  catch(err){setError(err?.message||"Could not save memory.");}
 }
 const tabs=[["agents","Agents",Bot],["developer","Developer",GitBranch],["capabilities","Capabilities",FlaskConical],["environments","Environments",Layers3],["workflows","Workflows",Workflow],["memory","Memory",Brain],["activity","Activity",Activity],["connections","Connections",Radio]];
 return <section className="utility-page" style={{maxWidth:980,margin:"0 auto",paddingBottom:90}}>
  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:14,marginBottom:20}}>
   <div><p className="panel-eyebrow"><Sparkles size={13}/> AURORA INTELLIGENCE</p><h1 style={{margin:"4px 0"}}>Agents<span>.</span></h1><p className="utility-intro">Create, coordinate and supervise your AI team across personal, creative and operational environments.</p></div>
   <div style={{width:58,height:58,borderRadius:18,display:"grid",placeItems:"center",background:"linear-gradient(135deg,rgba(61,199,222,.2),rgba(137,112,239,.2))",border:"1px solid rgba(255,255,255,.16)"}}><Bot size={28}/></div>
  </div>
  <div style={{display:"flex",gap:7,overflowX:"auto",paddingBottom:12,marginBottom:14}}>
   {tabs.map(([id,label,Icon])=><button key={id} type="button" onClick={()=>setTab(id)} aria-pressed={tab===id} style={{whiteSpace:"nowrap",border:"1px solid rgba(255,255,255,.14)",borderRadius:12,padding:"9px 12px",background:tab===id?"rgba(74,186,220,.18)":"rgba(255,255,255,.035)",color:"inherit",display:"flex",alignItems:"center",gap:7}}><Icon size={15}/>{label}</button>)}
  </div>
  {error&&<div role="alert" style={{...panel,borderColor:"rgba(255,110,110,.45)",marginBottom:12}}>{error}</div>}
  {notice&&<div role="status" style={{...panel,borderColor:"rgba(80,210,160,.35)",marginBottom:12}}>{notice}</div>}
  {tab==="agents"&&<>
   <div style={{...panel,marginBottom:14}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div><strong>Specialist team</strong><p style={muted}>Choose up to three agents to collaborate on one request.</p></div><span style={muted}>{agents.length} registered</span></div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:9,marginTop:12}}>
     {agents.map(agent=><button key={agent.id} type="button" onClick={()=>toggleAgent(agent.id)} aria-pressed={selected.includes(agent.id)} style={{textAlign:"left",border:"1px solid "+(selected.includes(agent.id)?"rgba(78,199,225,.65)":"rgba(255,255,255,.12)"),borderRadius:13,padding:12,background:selected.includes(agent.id)?"rgba(62,175,205,.12)":"rgba(255,255,255,.025)",color:"inherit"}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong style={{fontSize:13}}>{agent.name}</strong>{selected.includes(agent.id)&&<Check size={15}/>}</div>
      <p style={{...muted,margin:"6px 0"}}>{agent.description}</p><small style={muted}>{agent.type} · {agent.status}</small>
     </button>)}
    </div>
    <form onSubmit={collaborate} style={{marginTop:16,display:"grid",gap:9}}>
     <label style={muted}>What should the team work on?</label><textarea value={request} onChange={e=>setRequest(e.target.value)} rows={3} maxLength={8000} placeholder="Describe a task for your selected agents…" style={{...field,resize:"vertical"}}/>
     <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}><small style={muted}>{selected.length}/3 agents selected · Collaboration does not perform external or device actions.</small><button type="submit" disabled={busy||!request.trim()||!selected.length} style={{...action,opacity:(busy||!request.trim()||!selected.length)?0.45:1}}>{busy?"Working…":"Start collaboration"} <ChevronRight size={14}/></button></div>
    </form>
   </div>
   {result&&<div style={{...panel,marginBottom:14}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong>Collaboration result</strong><span style={muted}>{result.status}</span></div><p style={muted}>{result.note}</p>{result.results?.map(item=><div key={item.agentId} style={{borderTop:"1px solid rgba(255,255,255,.1)",padding:"10px 0"}}><strong>{agents.find(x=>x.id===item.agentId)?.name||item.agentId}</strong><p style={muted}>Status: {item.status}</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:12}}>{typeof item.result==="string"?item.result:JSON.stringify(item.result||item.reason||item.errorCode||"",null,2)}</pre></div>)}<div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginTop:12}}><small style={muted}>Was this result useful?</small><button type="button" disabled={!accessToken||!!feedback} onClick={()=>sendFeedback("success")} style={action}>Helpful</button><button type="button" disabled={!accessToken||!!feedback} onClick={()=>sendFeedback("user_correction")} style={{...action,background:"rgba(190,130,70,.28)"}}>Needs improvement</button>{feedback&&<small style={muted}>{feedback}</small>}</div></div>}
   <div style={panel}><strong>Create a custom agent</strong><p style={muted}>Create a reusable role and instruction profile. Custom agents do not run arbitrary code; a supported executor must be connected separately.</p><form onSubmit={createAgent} style={{display:"grid",gap:8}}><input required pattern="[a-z][a-z0-9_.-]{2,48}" value={custom.id} onChange={e=>setCustom(v=>({...v,id:e.target.value.toLowerCase()}))} placeholder="agent_id (e.g. report_writer)" style={field}/><input required maxLength={80} value={custom.name} onChange={e=>setCustom(v=>({...v,name:e.target.value}))} placeholder="Agent name" style={field}/><input maxLength={60} value={custom.role} onChange={e=>setCustom(v=>({...v,role:e.target.value}))} placeholder="Role" style={field}/><textarea required maxLength={500} rows={2} value={custom.description} onChange={e=>setCustom(v=>({...v,description:e.target.value}))} placeholder="Describe this agent's responsibility" style={field}/><button type="submit" style={action}><Plus size={15}/> Save custom agent</button></form></div>
  </>}
  {tab==="capabilities"&&<CapabilityLab/>}
  {tab==="environments"&&<div style={{display:"grid",gap:12}}>
   <div style={panel}>
    <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center"}}><div><strong>Universal environments</strong><p style={muted}>AURORA can model any kind of work or life environment — not just companies. Define the setting, then assemble the specialist roles it needs.</p></div><span style={muted}>{environmentList.length} created</span></div>
    <form onSubmit={async e=>{e.preventDefault();try{const env=environmentEngine.createEnvironment({name:environmentName,purpose:environmentPurpose,type:environmentType,context:environmentContext});await environmentEngine.flush();setEnvironmentId(env.id);setEnvironmentName("");setEnvironmentPurpose("");setEnvironmentContext("");setNotice("Environment created and saved.");}catch(err){setError(err.message);}}} style={{display:"grid",gap:8,marginTop:12}}>
     <input required maxLength={100} value={environmentName} onChange={e=>setEnvironmentName(e.target.value)} placeholder="Environment name (e.g. Community school)" style={field}/>
     <select value={environmentType} onChange={e=>setEnvironmentType(e.target.value)} style={field}>{environmentEngine.types.map(type=><option key={type} value={type}>{type.replaceAll("_"," ")}</option>)}</select>
     <textarea required minLength={10} maxLength={700} rows={2} value={environmentPurpose} onChange={e=>setEnvironmentPurpose(e.target.value)} placeholder="What should AURORA help operate or coordinate here?" style={field}/>
     <textarea maxLength={2000} rows={2} value={environmentContext} onChange={e=>setEnvironmentContext(e.target.value)} placeholder="Optional context, rules, resources and constraints" style={field}/>
     <button type="submit" style={action}><Plus size={15}/> Create environment</button>
    </form>
   </div>
   <div style={panel}>
    <strong>Environment workspace</strong>
    <select value={environmentId} onChange={e=>{setEnvironmentId(e.target.value);setRoleId("");}} style={{...field,marginTop:9}}><option value="">Choose an environment…</option>{environmentList.map(env=><option key={env.id} value={env.id}>{env.name} · {env.type.replaceAll("_"," ")}</option>)}</select>
    {environmentId&&<>
     <p style={muted}>{environmentList.find(x=>x.id===environmentId)?.purpose}</p>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8,margin:"12px 0"}}>
      <div><strong>{environmentCoverage?.roleCount||0}</strong><p style={muted}>Specialist roles</p></div><div><strong>{environmentCoverage?.assignedCapabilityCount||0}/{environmentCoverage?.capabilityCount||0}</strong><p style={muted}>Capabilities assigned</p></div><div><strong>{environmentCoverage?.status||"—"}</strong><p style={muted}>Readiness</p></div>
     </div>
     <div style={{borderTop:"1px solid rgba(255,255,255,.1)",paddingTop:12}}>
      <strong>Create a specialist role</strong><p style={muted}>Give each specialist a clear responsibility and only the capabilities it needs.</p>
      <form onSubmit={async e=>{e.preventDefault();try{const role=environmentEngine.createRole(environmentId,{name:roleName,purpose:rolePurpose,allowedCapabilities:roleCapabilities,autonomyMode:"supervised"});await environmentEngine.flush();setRoleId(role.id);setRoleName("");setRolePurpose("");setRoleCapabilities([]);setNotice("Specialist role created and saved with explicit capability permissions.");}catch(err){setError(err.message);}}} style={{display:"grid",gap:8}}>
       <input required maxLength={80} value={roleName} onChange={e=>setRoleName(e.target.value)} placeholder="Specialist role name" style={field}/>
       <textarea required minLength={10} maxLength={500} rows={2} value={rolePurpose} onChange={e=>setRolePurpose(e.target.value)} placeholder="What is this specialist responsible for?" style={field}/>
       <div style={{display:"grid",gap:6,maxHeight:190,overflowY:"auto",padding:8,border:"1px solid rgba(255,255,255,.1)",borderRadius:10}}><small style={muted}>Allowed capabilities (optional)</small>{environmentCapabilities.map(cap=><label key={cap.id} style={{display:"flex",gap:8,alignItems:"flex-start",fontSize:12}}><input type="checkbox" checked={roleCapabilities.includes(cap.id)} onChange={e=>setRoleCapabilities(old=>e.target.checked?[...old,cap.id]:old.filter(x=>x!==cap.id))}/><span>{cap.label}<small style={{...muted,display:"block"}}>{cap.id} · {cap.risk}{cap.readOnly?" · read-only":""}</small></span></label>)}</div>
       <button type="submit" style={action}><Plus size={15}/> Add specialist</button>
      </form>
     </div>
     <div style={{borderTop:"1px solid rgba(255,255,255,.1)",paddingTop:12}}><strong>Specialist team · {environmentRoles.length}</strong>{environmentRoles.map(role=><div key={role.id} style={{padding:"9px 0",borderBottom:"1px solid rgba(255,255,255,.07)"}}><strong>{role.name}</strong><p style={muted}>{role.purpose}</p><small style={muted}>{role.allowedCapabilities.length} capabilities · supervised · {role.status}</small></div>)}</div>
     <div style={{borderTop:"1px solid rgba(255,255,255,.1)",paddingTop:12}}>
      <strong>Agent Maker · suggested specialists</strong><p style={muted}>AURORA analyses this environment's purpose and suggests roles that may be missing. Suggestions never receive permissions automatically.</p>
      {environmentSuggestions.map(item=><div key={item.id} style={{padding:"9px 0",borderTop:"1px solid rgba(255,255,255,.07)"}}><strong>{item.name}</strong><p style={muted}>{item.purpose}</p><small style={muted}>{item.why}</small><div><button type="button" onClick={()=>{setRoleName(item.name);setRolePurpose(item.purpose);setRoleCapabilities([]);setNotice("Review the suggested role, then select its capabilities before adding it.");}} style={{...action,padding:"7px 10px",fontSize:11,marginTop:7}}>Configure this specialist</button></div></div>)}
      {!environmentSuggestions.length&&<p style={muted}>No obvious role gaps detected from the current description. You can still add a custom specialist above.</p>}
     </div>
     <div style={{borderTop:"1px solid rgba(255,255,255,.1)",paddingTop:12}}>
      <strong>Prepare a mission</strong><p style={muted}>Missions are routed through AURORA's shared task engine. Running one requires explicit confirmation and each capability keeps its own approval checks.</p>
      <form onSubmit={async e=>{e.preventDefault();try{const mission=environmentEngine.createMission({environmentId,roleId,title:missionTitle,outcome:missionOutcome,steps:[{capabilityId:missionCapability}]});await environmentEngine.flush();setMissionTitle("");setMissionOutcome("");setNotice("Mission prepared and saved. Review it below and explicitly confirm before execution.");}catch(err){setError(err.message);}}} style={{display:"grid",gap:8}}>
       <select required value={roleId} onChange={e=>setRoleId(e.target.value)} style={field}><option value="">Choose assigned specialist…</option>{environmentRoles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select>
       <input required maxLength={140} value={missionTitle} onChange={e=>setMissionTitle(e.target.value)} placeholder="Mission title" style={field}/>
       <textarea maxLength={500} rows={2} value={missionOutcome} onChange={e=>setMissionOutcome(e.target.value)} placeholder="Expected outcome" style={field}/>
       <select required value={missionCapability} onChange={e=>setMissionCapability(e.target.value)} style={field}><option value="">Choose one approved capability…</option>{environmentCapabilities.filter(cap=>environmentRoles.find(role=>role.id===roleId)?.allowedCapabilities.includes(cap.id)).map(cap=><option key={cap.id} value={cap.id}>{cap.label} · {cap.risk}</option>)}</select>
       <button type="submit" disabled={!roleId||!missionCapability} style={{...action,opacity:(!roleId||!missionCapability)?0.45:1}}>Prepare mission</button>
      </form>
      {environmentMissions.map(mission=><div key={mission.id} style={{padding:"10px 0",borderTop:"1px solid rgba(255,255,255,.1)"}}><strong>{mission.title}</strong><p style={muted}>{mission.outcome} · {mission.status}</p><button type="button" onClick={async()=>{if(!window.confirm("Run this mission now? Its listed capabilities may perform approved actions."))return;try{const result=await environmentEngine.runMission(mission.id,{confirmed:true});await environmentEngine.flush();setNotice("Mission result: "+result.status+" · verification: "+(result.verificationStatus||"not supplied"));}catch(err){setError(err.message);}}} style={action}>Review & confirm run</button></div>)}
     </div>
     <div style={{borderTop:"1px solid rgba(255,255,255,.1)",paddingTop:12}}>
      <strong>Continuous adaptation</strong><p style={muted}>Record missing capabilities or workflow gaps. AURORA creates review proposals; approval does not silently change code or permissions.</p>
      <form onSubmit={async e=>{e.preventDefault();try{environmentEngine.proposeAdaptation(environmentId,{gap:adaptationGap,proposal:adaptationProposal});await environmentEngine.flush();setAdaptationGap("");setAdaptationProposal("");setNotice("Adaptation proposal saved for review.");}catch(err){setError(err.message);}}} style={{display:"grid",gap:8}}>
       <input value={adaptationGap} onChange={e=>setAdaptationGap(e.target.value)} required minLength={8} placeholder="What capability or workflow is missing?" style={field}/>
       <textarea value={adaptationProposal} onChange={e=>setAdaptationProposal(e.target.value)} required minLength={8} rows={2} placeholder="Proposed improvement" style={field}/>
       <button type="submit" style={action}>Submit adaptation proposal</button>
      </form>
      {environmentEngine.listAdaptations(environmentId).map(item=><div key={item.id} style={{padding:"9px 0",borderTop:"1px solid rgba(255,255,255,.1)"}}><strong>{item.gap}</strong><p style={muted}>{item.proposal}</p><small style={muted}>{item.status} · no automatic code or permission changes</small>{item.status==="pending_review"&&<div style={{display:"flex",gap:7,marginTop:7}}><button type="button" onClick={()=>{try{environmentEngine.reviewAdaptation(item.id,{approved:true,reviewer:"Environment owner"});environmentEngine.flush().then(()=>setNotice("Approved for a separate implementation review. No code or permissions changed.")).catch(err=>setError(err.message));}catch(err){setError(err.message);}}} style={{...action,padding:"7px 9px",fontSize:11}}>Approve review</button><button type="button" onClick={()=>{try{environmentEngine.reviewAdaptation(item.id,{approved:false,reviewer:"Environment owner"});environmentEngine.flush().then(()=>setNotice("Adaptation proposal rejected.")).catch(err=>setError(err.message));}catch(err){setError(err.message);}}} style={{...action,padding:"7px 9px",fontSize:11,background:"rgba(190,80,90,.25)"}}>Reject</button></div>}</div>)}
     </div>
     <p style={{...muted,marginTop:12}}>Storage: {environmentEngine.persistenceStatus().configured?"account-scoped cloud storage configured":"local session only"} · pending writes: {environmentEngine.persistenceStatus().pending}. To enable cross-session sync, apply supabase/migrations/202611270001_aurora_environment_records.sql in Supabase SQL Editor. External integrations and background autonomy are not enabled or verified.</p>
    </>}
   </div>
  </div>}
  {tab==="developer"&&<DeveloperWorkspace/>}
  {tab==="workflows"&&<div style={panel}><div style={{display:"flex",justifyContent:"space-between",gap:10}}><strong>Saved workflows</strong><span style={muted}>{workflows.length} saved</span></div><p style={muted}>Workflow templates are reviewed and executed through AURORA's Action Engine. Every run needs a fresh plan and confirmation.</p>{workflows.length?workflows.map(item=><div key={item.id} style={{padding:"12px 0",borderTop:"1px solid rgba(255,255,255,.1)"}}><strong>{item.title}</strong><p style={muted}>{item.summary}</p><small style={muted}>{item.steps?.length||0} steps</small></div>):<p style={muted}>No saved workflows yet. Ask AURORA to prepare a workflow in Chat or Pulse.</p>}</div>}
  {tab==="memory"&&<div style={{display:"grid",gap:12}}><div style={panel}><strong>Scoped agent memory</strong><p style={muted}>Memory stays local-first. Choose a scope and owner before searching or saving.</p><select value={memoryScope} onChange={e=>{setMemoryScope(e.target.value);setMemoryOwner(e.target.value==="user"?"user":e.target.value==="shared_knowledge"?"shared":"default");}} style={field}>{auroraRuntime.agentMemory.scopes.map(scope=><option key={scope} value={scope}>{scope.replaceAll("_"," ")}</option>)}</select>{!["user","shared_knowledge"].includes(memoryScope)&&<input value={memoryOwner} onChange={e=>setMemoryOwner(e.target.value)} placeholder="Scope owner ID" style={{...field,marginTop:8}}/>}<form onSubmit={searchMemory} style={{display:"flex",gap:8,marginTop:9}}><input value={memoryQuery} onChange={e=>setMemoryQuery(e.target.value)} placeholder="Search this memory scope…" style={field}/><button type="submit" style={action}><Search size={15}/></button></form><form onSubmit={saveMemory} style={{display:"grid",gap:8,marginTop:10}}><textarea value={memoryDraft} onChange={e=>setMemoryDraft(e.target.value)} rows={2} placeholder="Add a note to this scope…" style={field}/><button type="submit" style={action}>Save approved memory</button></form></div><div style={panel}><strong>Memory records · {memories.length}</strong>{(memoryResults.length?memoryResults:memories).map(item=><div key={item.id} style={{padding:"10px 0",borderTop:"1px solid rgba(255,255,255,.1)"}}><strong>{item.title}</strong><p style={muted}>{item.content}</p><button type="button" onClick={()=>{if(window.confirm("Forget this memory record?")){auroraRuntime.agentMemory.forget(item.id,{scope:memoryScope,ownerId:memoryOwner});setNotice("Memory record forgotten.");}}} style={{...action,padding:"6px 9px",fontSize:11,background:"rgba(190,80,90,.25)"}}>Forget</button></div>)}</div></div>}
  {tab==="activity"&&<div style={panel}><strong>Execution history</strong><p style={muted}>Task journal stores bounded execution metadata. Interrupted tasks are review-only and never resume automatically.</p>{tasks.length?tasks.map(item=><div key={item.taskId} style={{padding:"10px 0",borderTop:"1px solid rgba(255,255,255,.1)"}}><strong>{item.title||"AURORA task"}</strong><p style={muted}>{item.status} · Updated {item.updatedAt?new Date(item.updatedAt).toLocaleString():"recently"}</p>{item.plan&&<small style={muted}>{item.plan.steps?.length||0} planned steps · fresh confirmation required for recovery</small>}</div>):<p style={muted}>No recorded tasks yet.</p>}</div>}
  {tab==="connections"&&<div style={{display:"grid",gap:14}}>
   <div style={panel}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}><div><strong>Integration directory</strong><p style={muted}>AURORA's provider catalogue. A listing is not a live connection: only verified, registered adapters can connect or perform actions.</p></div><span style={muted}>{integrationCatalog.filter(item=>item.status==="connected").length} connected · {integrationCatalog.length} listed</span></div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:10,marginTop:12}}>
     {integrationCatalog.map(item=><article key={item.id} style={{border:"1px solid rgba(255,255,255,.11)",borderRadius:14,padding:12,background:"rgba(255,255,255,.025)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}><div><strong>{item.name}</strong><p style={{...muted,margin:"4px 0"}}>{item.category}</p></div><span style={{fontSize:10,border:"1px solid rgba(255,255,255,.14)",borderRadius:20,padding:"4px 7px",whiteSpace:"nowrap"}}>{item.statusLabel}</span></div>
      <p style={muted}>{item.description}</p>
      <small style={muted}>Use cases: {item.useCases.join(" · ")}</small>
      <p style={{...muted,marginBottom:4}}>Permission groups: {item.permissionGroups.join(", ")}</p>
      <small style={{...muted,opacity:.85}}>{item.setupNote}</small>
     </article>)}
    </div>
   </div>
   <div style={panel}><strong>Connected MCP servers</strong><p style={muted}>MCP servers still pass through AURORA's trusted registry and shared Action Engine. Remote manifests cannot inject executable code.</p>{mcpServers.length?mcpServers.map(item=><div key={item.id} style={{padding:"10px 0",borderTop:"1px solid rgba(255,255,255,.1)"}}><strong>{item.name}</strong><p style={muted}>{item.endpoint}</p><small style={muted}>{item.status} · {item.capabilities?.length||0} approved capabilities</small></div>):<p style={muted}>No MCP servers connected in this app session. Cloudflare-hosted research connectors are managed separately by the AURORA Worker.</p>}</div>
  </div>}
  <div style={{...muted,display:"flex",alignItems:"center",gap:7,marginTop:14}}><ShieldCheck size={15}/> Permissions, confirmations and Android access controls remain enforced.</div>
 </section>;
}
