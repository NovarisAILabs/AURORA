const assert=require("node:assert/strict");
(async()=>{
 const {createAuroraAgentFactory}=await import("../src/core/aurora-agent-factory.js");
 const values=new Map(); const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
 const agents=[]; const registry={list:()=>agents,createCustom:(item,approval)=>{assert.equal(approval.approved,true);const saved={...item,type:"custom"};agents.push(saved);return saved;}};
 let now=1000; const factory=createAuroraAgentFactory({registry,storage,now:()=>now,minimumSamples:3});
 const draft=factory.createDraft({id:"invoice_helper",name:"Invoice Helper",role:"writing",description:"Prepares clear invoice drafts and checks required fields before review."});
 assert.equal(draft.status,"draft"); assert.equal(factory.evaluate(draft.id).passed,true);
 assert.throws(()=>factory.publish(draft.id),/approval/i);
 const published=factory.publish(draft.id,{approved:true}); assert.equal(published.agent.id,"invoice_helper"); assert.equal(factory.listDrafts()[0].status,"published");
 factory.recordOutcome({category:"writing",outcome:"failure"}); factory.recordOutcome({category:"writing",outcome:"user_correction"}); factory.recordOutcome({category:"writing",outcome:"failure"});
 const review=factory.runDailyReview(); assert.equal(review.suggestions[0].category,"writing"); assert.equal(review.automaticPublication,false);
 assert.throws(()=>factory.createDraft({id:"x",name:"X",description:"tiny"}));
 console.log("AURORA Agent Factory tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
