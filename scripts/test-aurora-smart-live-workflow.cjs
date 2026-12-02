const assert = require("node:assert/strict");
const fs = require("node:fs");
const app = fs.readFileSync("src/App.jsx", "utf8");
const styles = fs.readFileSync("src/styles.css", "utf8");
for (const expected of [
  "runAuroraDeepWork(",
  "finishWorkflow(error?.name === \"AbortError\" ? \"cancelled\" : \"failed\")",
  "signal: workflowController.signal",
  "updateWorkflowStep(\"response\", \"in_progress\"",
  "updateWorkflowStep(\"deliverable\", \"completed\""
]) assert.ok(app.includes(expected), "Missing retained internal task-engine contract: " + expected);
assert.ok(!app.includes('{page === "chat" && ('), "The retired main Chat page must not be rendered");
assert.ok(!app.includes('message.workflow && <AuroraLiveWorkflow workflow={message.workflow}/>'), "The retired chat page must not render its live-workflow panel");
assert.ok(!app.includes('localStorage.setItem("aurora-live-workflow"'), "Retired chat workflow snapshots must not be persisted");
assert.doesNotMatch(app, /workflowPercent|fakeProgress|Math\.random\(\).*progress/i);
console.log("AURORA internal task-engine contracts passed; main Chat workflow UI is retired.");
