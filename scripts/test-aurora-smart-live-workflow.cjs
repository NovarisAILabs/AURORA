const assert = require("node:assert/strict");
const fs = require("node:fs");
const app = fs.readFileSync("src/App.jsx", "utf8");
const styles = fs.readFileSync("src/styles.css", "utf8");
for (const expected of [
  "shouldShowAuroraLiveWorkflow",
  "chatMode === \"agents\" || attachment || artifactRequest",
  "function AuroraLiveWorkflow",
  "Worked for {duration}",
  "aria-expanded={expanded}",
  "updateWorkflowStep(\"route\", \"in_progress\"",
  "updateWorkflowStep(\"route\", \"completed\"",
  "updateWorkflowStep(\"response\", \"in_progress\"",
  "updateWorkflowStep(\"response\", \"completed\"",
  "updateWorkflowStep(\"deliverable\", \"completed\"",
  "finishWorkflow(\"completed\")",
  "finishWorkflow(error?.name === \"AbortError\" ? \"cancelled\" : \"failed\")",
  "signal: workflowController.signal",
  "workflowAbortRef.current?.abort()",
  "status: \"interrupted\"",
  "localStorage.setItem(\"aurora-live-workflow\"",
  "message.workflow && <AuroraLiveWorkflow workflow={message.workflow}/>"
]) assert.ok(app.includes(expected), "Missing live workflow contract: " + expected);
for (const expected of [".aurora-live-workflow", ".workflow-step.step-completed", ".aurora-workflow-cancel", "@keyframes auroraWorkflowPulse"])
  assert.ok(styles.includes(expected), "Missing workflow styling: " + expected);
assert.doesNotMatch(app, /workflowPercent|fakeProgress|Math\.random\(\).*progress/i);
console.log("AURORA smart live workflow UI contracts passed.");
