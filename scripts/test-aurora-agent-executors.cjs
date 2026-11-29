(async () => {
 const assert = await import("node:assert/strict");
 const { createAuroraAgentExecutors } = await import("../src/core/aurora-agent-executors.js");
 let executed = 0;
 let preparedTaskId = null;
 const deps = {
  taskOrchestrator: { createPlan: input => ({ id:"task-preview-1", title:input.title, summary:input.summary, steps:input.steps.map(step=>({...step,label:"Prepared "+step.capabilityId,risk:"medium",approvalRequired:true})) }), runPlan: async () => ({status:"confirmation_required"}) },
  onPlanPrepared: id => { preparedTaskId = id; },
  actionEngine: { listCapabilities: () => [
   { id:"android.open_app", label:"Open app", category:"device", risk:"medium", approvalRequired:true },
   { id:"maps.get_directions", label:"Get directions", category:"maps", risk:"low", approvalRequired:false }
  ], execute: async () => { executed++; return { status:"completed" }; } },
  planActions: () => ({ title:"Preview", summary:"Open app then directions", steps:[
   { id:"step-1", capabilityId:"android.open_app", input:{packageName:"com.example"}, dependsOn:[] },
   { id:"step-2", capabilityId:"maps.get_directions", input:{destination:"School"}, dependsOn:["step-1"] }
  ] }),
  memory: { search: () => [{id:"m1",title:"School note",content:"Remember revision",score:1}] },
  knowledgeUniverse: { search: () => [{id:"k1",title:"Biology",type:"document",summary:"Cell notes",source:"user-approved"}] },
  knowledge: { search: () => [{id:"g1",label:"Cell",type:"concept",description:"Biology concept"}] },
  learningUniverse: { listPlans: () => [{id:"p1",title:"Biology revision",subject:"Biology",goal:"Prepare for exam",topics:[{name:"Cells"}]}] },
  workflows: { list: () => [{id:"w1",title:"Morning routine",summary:"Review tasks",steps:[{},{}]}] },
  taskJournal: { list: () => [{taskId:"t1",status:"interrupted",updatedAt:"today",plan:{steps:[{}]}}] },
  routines: { list: () => [{id:"r1",title:"Revision reminder",at:"tomorrow",status:"scheduled"}] },
  mcpRegistry: { list: () => [{id:"exa",name:"Exa Search",status:"connected",transport:"https"}] },
  research: async query => ({query,items:[{title:"Evidence"}]})
 };
 const agents = createAuroraAgentExecutors(deps);
 const plan = agents.planner("open an app then get directions");
 assert.equal(plan.kind,"task_plan_preview");
 assert.equal(plan.planId,"task-preview-1");
 assert.equal(preparedTaskId,"task-preview-1");
 assert.equal(plan.requiresConfirmation,true);
 assert.equal(plan.actionsExecuted,false);
 assert.equal(plan.steps.length,2);
 assert.equal(agents.memory("school").matches[0].id,"m1");
 assert.equal(agents.knowledge("cell").sources[0].id,"k1");
 assert.equal(agents.learning("biology").plans[0].id,"p1");
 assert.equal(agents.school("biology").plans[0].id,"p1");
 assert.equal(agents.productivity("tasks").recentTasks[0].taskId,"t1");
 assert.equal(agents.automation("review").workflows[0].id,"w1");
 assert.equal(agents.security("maps").capabilities[0].id,"maps.get_directions");
 assert.equal(agents.browser().connectors[0].id,"exa");
 assert.equal((await agents.writing("Draft a school announcement")).kind,"writing_task");
 assert.equal((await agents.developer("Fix login crash")).kind,"developer_tools_unavailable");
 assert.equal(agents.device("Open WhatsApp").requiresFreshConfirmation,true);
 const research = await agents.research("latest science news");
 assert.equal(research.kind,"research_tool_result");
 assert.equal(research.untrustedSourceContent,true);
 for (const id of ["browser","device"]) assert.equal(agents[id]("review").actionsExecuted,false);
 assert.equal((await agents.writing("review")).actionsExecuted,false);
 assert.equal((await agents.developer("review")).actionsExecuted,false);
 assert.equal(executed,0,"agent executors must never run Action Engine side effects");
 const unsupported = createAuroraAgentExecutors({...deps,planActions:()=>({unsupported:true,unsupportedClauses:["send message"]})}).planner("send message");
 assert.equal(unsupported.kind,"needs_clarification");
 assert.equal(unsupported.actionsExecuted,false);
 console.log("AURORA built-in specialist agent executor tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
