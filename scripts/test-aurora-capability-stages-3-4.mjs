import assert from "node:assert/strict";
import { createAuroraCapabilitySandbox } from "../src/core/aurora-capability-sandbox.js";
import { createAuroraCapabilityDiscovery } from "../src/core/aurora-capability-discovery.js";

class MemoryStorage {
  constructor(){this.values=new Map();}
  getItem(key){return this.values.has(key)?this.values.get(key):null;}
  setItem(key,value){this.values.set(key,String(value));}
}
let executions=0;
const capabilities=[
  {id:"files.export_text_document",label:"Export text document",category:"files",description:"Export a prepared text document to a downloadable file.",risk:"low",approvalRequired:false},
  {id:"android.open_app",label:"Open an app",category:"device",description:"Launch an installed Android application.",risk:"low",approvalRequired:false}
];
const actionEngine={
  listCapabilities:()=>capabilities,
  getAvailability:async id=>({available:id!=="android.open_app",reason:id==="android.open_app"?"Android is not available in this test.":null}),
  validateInput:async (id,input)=>id==="files.export_text_document"&&typeof input?.content==="string"?{valid:true,reason:null}:{valid:false,reason:"Document content is required."},
  execute:async()=>{executions++;return {status:"completed"};}
};
const storage=new MemoryStorage();
const sandbox=createAuroraCapabilitySandbox({actionEngine,storage,now:()=> "2026-11-29T00:00:00.000Z",createId:(()=>{let n=0;return()=> "test-id-"+(++n);})()});
const discovery=createAuroraCapabilityDiscovery({actionEngine,sandbox,now:()=>1764374400000});
sandbox.setOwner("user-a");

const reused=await discovery.prepare("Export a text document for me.");
assert.equal(reused.status,"no_generation_needed");
assert.equal(reused.analysis.strategy,"reuse_existing");
assert.equal(reused.analysis.matches[0].id,"files.export_text_document");

const reusableResources = createAuroraCapabilityDiscovery({
  actionEngine,
  sandbox,
  agents: { list: () => [{ id: "project_coordinator", name: "Project Coordinator", description: "Coordinates project milestones and dependencies." }] },
  workflows: { list: () => [{ id: "project_milestones", title: "Project milestones", summary: "Organises project milestones and dependencies." }] },
  now: () => 1764374400000
});
const resourceAnalysis = await reusableResources.analyze("Coordinate project milestones.");
assert.equal(resourceAnalysis.strategy, "compose_existing");
assert.equal(resourceAnalysis.existingResources.agents.length, 1);
assert.equal(resourceAnalysis.existingResources.workflows.length, 1);

const generated=await discovery.prepare("Build a small website with a working live preview.");
assert.equal(generated.status,"sandbox_draft_created");
assert.equal(generated.analysis.risk,"low");
assert.equal(generated.draft.sandboxOnly,true);
assert.equal(generated.draft.executesCode,false);
assert.equal(generated.draft.networkAccess,false);
assert.deepEqual(generated.draft.permissionGrants,[]);
assert.equal(generated.draft.publishedToProduction,false);
assert.equal(generated.draft.steps.length,0);
assert.match(generated.draft.missingIntegrations.join(" "),/developer workspace/i);

const sensitive=await discovery.prepare("Transfer funds from my bank account to another account.");
assert.equal(sensitive.status,"approval_required");
assert.equal(sensitive.analysis.requiresHumanApproval,true);
assert.equal(sensitive.draft,null);

assert.throws(()=>sandbox.createDraft({title:"Bad code",summary:"This proposal attempts to execute code.",sourceCode:"alert(1)",steps:[]}),/Executable code/);
assert.throws(()=>sandbox.createDraft({title:"Unknown tool",summary:"This proposal references an unknown capability.",steps:[{capabilityId:"unknown.adapter",input:{}}]}),/unregistered capability/);

const isolatedSandbox = createAuroraCapabilitySandbox({actionEngine,storage,now:()=> "2026-11-29T00:00:00.000Z"});
isolatedSandbox.setOwner("user-b");
assert.equal(isolatedSandbox.list().length,0,"Sandbox drafts must not leak between accounts.");
isolatedSandbox.setOwner("user-a");
assert.ok(isolatedSandbox.list().some(item=>item.id===generated.draft.id),"The owning account can recover its sandbox drafts.");

const blueprintReport=await sandbox.runContractTests(generated.draft.id);
assert.equal(blueprintReport.passed,false);
assert.equal(blueprintReport.executed,false);
assert.equal(blueprintReport.sideEffects,false);
assert.equal(executions,0);
assert.throws(()=>sandbox.publishToSandbox(generated.draft.id,{approved:true}),/passing sandbox-verified/);

const valid=sandbox.createDraft({
  id:"cap-export-test",
  title:"Export document contract",
  summary:"A sandbox contract test for the existing text document export capability.",
  risk:"low",
  steps:[{capabilityId:"files.export_text_document",input:{content:"Example document"}}]
});
const validReport=await sandbox.runContractTests(valid.id);
assert.equal(validReport.passed,true);
assert.equal(validReport.executed,false);
assert.equal(validReport.generatedCodeEvaluated,false);
assert.equal(executions,0);
const published=sandbox.publishToSandbox(valid.id,{approved:true});
assert.equal(published.status,"sandbox_published");
assert.equal(published.sandboxOnly,true);
assert.equal(published.publishedToProduction,false);

const unavailable=sandbox.createDraft({
  id:"cap-android-test",
  title:"Android launch contract",
  summary:"A contract test that checks an unavailable native Android adapter.",
  steps:[{capabilityId:"android.open_app",input:{packageName:"com.example.app"}}]
});
const unavailableReport=await sandbox.runContractTests(unavailable.id);
assert.equal(unavailableReport.passed,false);
assert.equal(unavailableReport.checks[0].status,"unavailable");
assert.equal(executions,0);

console.log("AURORA capability discovery and sandbox contracts passed.");
