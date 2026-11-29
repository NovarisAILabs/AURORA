const assert = require("node:assert/strict");
(async () => {
 const { createAuroraAgentExecutionService } = await import("../src/core/aurora-agent-execution-service.js");
 const events=[];
 const agents={get:id=>id==="writer"?{id,name:"Writing Agent"}:id==="offline"?{id,name:"Offline Agent"}:id==="developer"?{id,name:"Developer Agent"}:null,run:async id=>id==="offline"?{status:"adapter_unavailable",reason:"No adapter"}:id==="developer"?{status:"completed",result:{kind:"developer_tools_unavailable",status:"unavailable",note:"Repository adapter not connected"}}:{result:{kind:"draft",text:"A complete draft"}}};
 const service=createAuroraAgentExecutionService({agents,events:{publish:(type,payload)=>events.push({type,payload})},createId:()=>"run-"+Math.random().toString(36).slice(2)});
 const completed=await service.run("writer","Draft a short note");
 assert.equal(completed.status,"completed"); assert.equal(completed.result.kind,"draft");
 const unavailable=await service.run("offline","Do a task");
 assert.equal(unavailable.status,"adapter_unavailable"); assert.match(unavailable.reason,/No adapter/);
 const developer=await service.run("developer","Fix a bug");\n assert.equal(developer.status,"unavailable"); assert.match(developer.reason,/Repository adapter not connected/);\n assert.equal((await service.run("missing","hello")).status,"not_found");
 assert.ok(service.list().length>=2);
 assert.ok(events.some(x=>x.type==="agent.execution_started"));
 assert.ok(events.some(x=>x.type==="agent.execution_finished"));
 console.log("AURORA agent execution service tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});