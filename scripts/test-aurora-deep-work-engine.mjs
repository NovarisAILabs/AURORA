import assert from "node:assert/strict";
import { createAuroraDeepWorkStages, isAuroraDeepWorkRequest, runAuroraDeepWork } from "../src/core/aurora-deep-work-engine.js";

assert.equal(isAuroraDeepWorkRequest("Build a complete student management web app with attendance and reports"), true);
assert.equal(isAuroraDeepWorkRequest("What is photosynthesis?"), false);
assert.equal(isAuroraDeepWorkRequest("Please fix this project", true), true);
assert.deepEqual(createAuroraDeepWorkStages("Build an app").map(stage => stage.id), ["plan", "build", "review"]);

const calls = [];
const result = await runAuroraDeepWork({
  request: "Build a school portal",
  artifactRequest: true,
  runStage: async ({ stage, priorOutput }) => {
    calls.push({ id: stage.id, priorOutput });
    return { reply: stage.id + " output", provider: "test" };
  }
});
assert.deepEqual(calls.map(call => call.id), ["plan", "build", "review"]);
assert.equal(calls[1].priorOutput, "plan output");
assert.equal(calls[2].priorOutput, "build output");
assert.equal(result.reply, "review output");
assert.equal(result.deepWork, true);
console.log("AURORA deep-work engine tests passed.");
