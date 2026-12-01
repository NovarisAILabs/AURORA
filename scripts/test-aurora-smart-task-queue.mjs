import assert from "node:assert/strict";
import { classifyAuroraQueuedMessage } from "../src/core/aurora-smart-task-queue.js";

assert.equal(classifyAuroraQueuedMessage("Also add a dark mode toggle", "Build a school management app with student attendance"), "follow_up");
assert.equal(classifyAuroraQueuedMessage("Make it responsive on mobile", "Build a school management app with student attendance"), "follow_up");
assert.equal(classifyAuroraQueuedMessage("Find the weather in Tokyo", "Build a school management app with student attendance"), "separate");
assert.equal(classifyAuroraQueuedMessage("Explain photosynthesis", ""), "separate");
assert.equal(classifyAuroraQueuedMessage("", "Build a school management app"), "separate");
console.log("AURORA smart task queue classification tests passed.");
