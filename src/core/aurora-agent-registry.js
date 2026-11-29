import { readStoredJson, isRecord } from "./aurora-storage-guard.js";
const KEY="aurora-agents-v1", SAFE_ID=/^[a-z][a-z0-9_.-]{2,48}$/;
const BUILT_INS=[
{id:"research",name:"Research Agent",description:"Researches questions using AURORA's registered research tools.",role:"research",specialistId:"context_intelligence"},
{id:"developer",name:"Developer Agent",description:"Helps with code, debugging and repository tasks.",role:"development"},
{id:"planner",name:"Planning Agent",description:"Breaks complex requests into reviewable task plans.",role:"planning"},
{id:"browser",name:"Browser Agent",description:"Coordinates supported browser tools when configured.",role:"browser"},
{id:"memory",name:"Memory Agent",description:"Finds and organises user-approved saved context.",role:"memory"},
{id:"device",name:"Device Agent",description:"Coordinates explicitly permitted Android capabilities.",role:"device"},
{id:"school",name:"Learning Agent",description:"Supports school, revision and study workflows.",role:"learning"},
{id:"automation",name:"Automation Agent",description:"Prepares routines and workflows for review.",role:"automation"},
{id:"writing",name:"Writing Agent",description:"Drafts and improves written work.",role:"writing"},
{id:"knowledge",name:"Knowledge Agent",description:"Searches authorised knowledge sources.",role:"knowledge"},
{id:"productivity",name:"Productivity Agent",description:"Organises tasks and personal workflows.",role:"productivity"},
{id:"security",name:"Security Agent",description:"Reviews action risks and permission boundaries.",role:"security"}
];
function createAuroraAgentRegistry({storage=globalThis.localStorage,specialists=null,tasks=null,events=null,workspace=null,now=()=>Date.now()}={}) {
 const temporary=new Map(), executors=new Map();
 const read=()=>readStoredJson(storage,KEY,[],v=>Array.isArray(v)&&v.length<=100&&v.every(x=>isRecord(x)&&SAFE_ID.test(String(x.id||""))&&typeof x.name==="string"&&typeof x.description==="string"&&typeof x.role==="string"&&x.status==="custom"&&x.executesCode===false),"AURORA agents");
 const write=v=>{if(!storage?.setItem)throw new Error("Agent storage is unavailable.");storage.setItem(KEY,JSON.stringify(v.slice(-100)));};
 const normalise=v=>{const id=String(v?.id||"").toLowerCase(),name=String(v?.name||"").trim(),description=String(v?.description||"").trim(),role=String(v?.role||"general").trim();if(!SAFE_ID.test(id)||!name||!description)throw new Error("Agent ID, name and description are required.");if(name.length>80||description.length>500||role.length>60)throw new Error("Agent details exceed the allowed length.");return {id,name,description,role};};
 function list(){const custom=read();const active=[...temporary.values()].filter(x=>x.expiresAt>now());for(const [id,x] of temporary)if(x.expiresAt<=now())temporary.delete(id);return [...BUILT_INS.map(x=>({...x,type:"permanent",status:"available"})),...custom.map(x=>({...x,type:"custom",status:"available"})),...active];}
 function get(id){return list().find(x=>x.id===String(id))||null;}
 function createCustom(definition,approval={}){if(approval.approved!==true)throw Object.assign(new Error("Approval is required to save a custom agent."),{code:"APPROVAL_REQUIRED"});const item=normalise(definition);if(get(item.id))throw new Error("That agent ID is already in use.");const saved={...item,type:"custom",status:"custom",createdAt:new Date(now()).toISOString(),executesCode:false};write([...read(),saved]);events?.publish?.("agent.created",{agentId:item.id},{source:"agent_registry"});return Object.freeze({...saved});}
 function createTemporary(definition,{ttlMs=3600000}={}){const item=normalise(definition);if(get(item.id))throw new Error("That agent ID is already in use.");if(temporary.size>=12)throw new Error("Temporary agent limit reached.");const value=Object.freeze({...item,type:"temporary",status:"available",createdAt:new Date(now()).toISOString(),expiresAt:now()+Math.max(60000,Math.min(86400000,Number(ttlMs)||3600000)),executesCode:false});temporary.set(item.id,value);events?.publish?.("agent.temporary_created",{agentId:item.id},{source:"agent_registry"});return value;}
 function registerExecutor(id,run){if(!get(id)||typeof run!=="function")throw new Error("A known agent and executor function are required.");executors.set(String(id),run);return()=>executors.delete(String(id));}
 async function run(id,input,context={}){const agent=get(id);if(!agent)return {status:"not_found",agentId:String(id)};const text=String(input||"").trim();if(!text||text.length>8000)return {status:"invalid_input",agentId:agent.id};const executor=executors.get(agent.id);const workspaceAccess=workspace?Object.freeze({listProjects:()=>workspace.listProjects(),getActiveProject:()=>workspace.getActiveProject(),getProject:(projectId)=>workspace.getProject(projectId)}):null;if(executor)return {status:"completed",agentId:agent.id,result:await executor(text,Object.freeze({...context,agentId:agent.id,workspace:workspaceAccess}))};if(agent.specialistId&&specialists?.coordinate){const result=await specialists.coordinate(text,{limit:1,...context,workspace:workspaceAccess});return {...result,agentId:agent.id};}if(agent.role==="planning"&&tasks?.createPlan)return {status:"ready_for_review",agentId:agent.id,note:"Use AURORA's task planner to prepare and review a plan before execution."};return {status:"adapter_unavailable",agentId:agent.id,reason:"This agent is registered; its optional adapter is not configured. No action was taken."};}
 function remove(id){if(temporary.delete(String(id)))return true;const before=read(),after=before.filter(x=>x.id!==String(id));if(after.length===before.length)return false;write(after);executors.delete(String(id));events?.publish?.("agent.removed",{agentId:String(id)},{source:"agent_registry"});return true;}
 return Object.freeze({list,get,createCustom,createTemporary,registerExecutor,run,remove});
}
export {createAuroraAgentRegistry,BUILT_INS as AURORA_BUILT_IN_AGENTS};
