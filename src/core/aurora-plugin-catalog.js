const CATEGORIES=[
{id:"agents",name:"Agent Collaboration",description:"Coordinate AURORA specialist agents on bounded tasks.",terms:["agents","agent","collaborate","specialist"]},
{id:"research",name:"Research",description:"Search and investigate information.",terms:["search","research","web","news"]},
{id:"browser",name:"Browser",description:"Supported browser and page-reading tools.",terms:["browser","webpage","website"]},
{id:"development",name:"Development",description:"Code, debugging and repository capabilities.",terms:["developer","code","github","debug"]},
{id:"communication",name:"Communication",description:"Supported messaging and communication handoffs.",terms:["communication","contact","message","email"]},
{id:"device",name:"Android Device",description:"Android capabilities guarded by native permissions.",terms:["device","android","phone"]},
{id:"learning",name:"Learning",description:"Study, school and learning capabilities.",terms:["learning","study","school","education"]},
{id:"knowledge",name:"Knowledge",description:"Saved knowledge, files and memory retrieval.",terms:["knowledge","memory","document","file"]},
{id:"automation",name:"Automation",description:"Workflows, routines and scheduled operations.",terms:["automation","workflow","routine","schedule"]},
{id:"productivity",name:"Productivity",description:"Tasks, reminders, calendar and planning.",terms:["productivity","task","reminder","calendar"]},
{id:"media",name:"Media & Creativity",description:"Supported file and creative tools.",terms:["media","image","creative","camera"]},
{id:"integrations",name:"Integrations & MCP",description:"Connected services and approved MCP tools.",terms:["integration","mcp","connector","external"]},
{id:"system",name:"AURORA System",description:"Diagnostics, permissions and system capabilities.",terms:["system","security","diagnostic","settings"]}
];
const KEY="aurora-plugin-preferences-v1";
function createAuroraPluginCatalog({storage=globalThis.localStorage,getCapabilities=()=>[],getAgents=()=>[],extensions=null,mcpRegistry=null,actionEngine=null,events=null}={}) {
 const read=()=>{if(!storage?.getItem)return {};try{const v=JSON.parse(storage.getItem(KEY)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)&&Object.entries(v).every(([k,x])=>/^[a-z][a-z0-9_.-]{1,48}$/.test(k)&&typeof x==="boolean")?v:{};}catch{return {};}};
 const write=v=>{if(!storage?.setItem)throw new Error("Plugin preferences are unavailable.");storage.setItem(KEY,JSON.stringify(v));};
 function list(){const caps=getCapabilities(),agents=getAgents(),installed=extensions?.list?.()||[],mcpServers=mcpRegistry?.list?.()||[],settings=read();return CATEGORIES.map(cat=>{const tools=caps.filter(c=>cat.terms.some(term=>(String(c.id)+" "+String(c.label)+" "+String(c.description)+" "+String(c.category)).toLowerCase().includes(term)));const matchingAgents=agents.filter(a=>cat.terms.some(term=>(a.id+" "+a.role+" "+a.description).toLowerCase().includes(term)));const ext=installed.filter(e=>e.status==="installed"&&e.capabilities.some(id=>tools.some(t=>t.id===id)));const servers=cat.id==="integrations"?mcpServers:[];const enabled=settings[cat.id]!==false;const readyCount=tools.length+matchingAgents.length+ext.length+servers.length;return {...cat,enabled,tools:tools.map(t=>({id:t.id,label:t.label,description:t.description,risk:t.risk,approvalRequired:t.approvalRequired})),agents:matchingAgents.map(a=>({id:a.id,name:a.name})),extensions:ext.map(e=>({id:e.id,name:e.name})),mcpServers:servers.map(x=>({id:x.id,name:x.name,status:x.status})),available:readyCount>0,status:!enabled?"disabled":readyCount?"ready":"not_configured"};});}
 function search(query=""){const q=String(query).trim().toLowerCase();return list().filter(x=>!q||[x.id,x.name,x.description,...x.tools.map(t=>t.label),...x.agents.map(a=>a.name)].join(" ").toLowerCase().includes(q));}
 function setEnabled(id,enabled){if(!CATEGORIES.some(x=>x.id===id))throw new Error("Unknown plugin category.");const state=read();state[id]=enabled===true;write(state);events?.publish?.("plugin.state_changed",{pluginId:id,enabled:state[id]},{source:"plugin_catalog"});return list().find(x=>x.id===id);}
 async function invoke(categoryId,capabilityId,input={}){const category=list().find(x=>x.id===categoryId);if(!category)throw new Error("Plugin not found.");if(!category.enabled)throw Object.assign(new Error("This plugin is disabled."),{code:"PLUGIN_DISABLED"});if(!category.tools.some(x=>x.id===capabilityId))throw new Error("Capability is not registered in this plugin.");if(!actionEngine?.execute)throw new Error("AURORA Action Engine unavailable.");return actionEngine.execute({capabilityId,input:input&&typeof input==="object"?input:{},requestedBy:"plugin:"+categoryId});}
 return Object.freeze({list,search,get:id=>list().find(x=>x.id===id)||null,setEnabled,invoke,categories:()=>CATEGORIES.map(x=>({...x,terms:[...x.terms]}))});
}
export {createAuroraPluginCatalog};
