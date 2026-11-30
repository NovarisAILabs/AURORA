const assert = require("node:assert/strict");
(async () => {
 const { createAuroraBackgroundTaskCoordinator } = await import("../src/core/aurora-background-task-coordinator.js");
 let resolveRun; const events=[];
 const tasks={getPlan:id=>id==="task-123"?{id}:null,runPlan:(id,opts)=>new Promise(resolve=>{assert.equal(opts.confirmed,true);resolveRun=resolve;}),cancelPlan:id=>id==="task-123"};
 const journal={get:()=>null,list:()=>[]};
 const coordinator=createAuroraBackgroundTaskCoordinator({tasks,journal,events:{publish:(type,payload)=>events.push({type,payload})},maxConcurrent:1});
 assert.equal(coordinator.start("task-123").status,"confirmation_required");
 assert.equal(coordinator.start("missing",{confirmed:true}).status,"invalid_plan");
 assert.equal(coordinator.start("task-123",{confirmed:true}).status,"running");
 assert.deepEqual(coordinator.active(),["task-123"]);
 assert.equal(coordinator.cancel("task-123"),true);
 resolveRun({taskId:"task-123",status:"cancelled",verificationStatus:"not_applicable",steps:[]});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(coordinator.get("task-123").status,"cancelled");
 assert.ok(events.some(x=>x.type==="background_task.queued"));
 assert.ok(events.some(x=>x.type==="background_task.finished"));
 console.log("AURORA background task coordinator tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});