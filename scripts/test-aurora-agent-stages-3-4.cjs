(async () => {
 const assert = await import("node:assert/strict");
 const { createAuroraAgentMemory } = await import("../src/core/aurora-agent-memory.js");
 const { createAuroraWorkflowControl } = await import("../src/core/aurora-workflow-control.js");
 const records = new Map();
 const memory = {
  remember(input) { const row={...input,id:input.id||"m"+(records.size+1)}; records.set(row.id,row); return row; },
  search(query) { return [...records.values()].filter(x=>(x.content+" "+x.title).toLowerCase().includes(String(query).toLowerCase())); },
  list() { return [...records.values()]; }, forget(id) { return records.delete(id); }
 };
 const agentMemory=createAuroraAgentMemory({memory});
 assert.throws(()=>agentMemory.save({scope:"agent",ownerId:"research",content:"private note"}),/approval/i);
 agentMemory.save({scope:"agent",ownerId:"research",content:"research-only context",approved:true});
 agentMemory.save({scope:"user",content:"user preference",approved:true});
 assert.equal(agentMemory.search("context",{scope:"agent",ownerId:"research"}).length,1);
 assert.equal(agentMemory.search("preference",{scope:"agent",ownerId:"research"}).length,0);
 assert.equal(agentMemory.forget("m2",{scope:"agent",ownerId:"research"}),false);
 assert.equal(agentMemory.forget("m1",{scope:"agent",ownerId:"research"}),true);
 let confirmed=false, scheduled=false;
 const workflows={save:v=>v,list:()=>[],get:id=>id==="w1"?{id,title:"Routine"}:null,instantiate:()=>({id:"p1"})};
 const tasks={createPlan:()=>({id:"p1"}),runPlan:async(_p,o)=>{confirmed=o.confirmed;return {status:o.confirmed?"running":"confirmation_required"};}};
 const routines={schedule:async()=>{scheduled=true;return {id:"r1"};},cancel:async()=>({cancelled:true}),list:()=>[]};
 const control=createAuroraWorkflowControl({workflows,tasks,routines});
 assert.equal((await control.run("w1",{},[])).status,"confirmation_required");
 assert.equal(confirmed,false);
 assert.equal((await control.run("w1",{confirmed:true},[])).status,"running");
 assert.equal(confirmed,true);
 await assert.rejects(()=>control.schedule("w1",Date.now()+60000),/approval/i);
 assert.equal(scheduled,false);
 assert.equal((await control.schedule("w1",Date.now()+60000,{approved:true})).scheduled,true);
 assert.equal(scheduled,true);
 console.log("AURORA stages 3–4 scoped memory and workflow control tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
