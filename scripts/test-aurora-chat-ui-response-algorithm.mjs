import assert from "node:assert/strict";
import { prepareAuroraChatUIResponse } from "../src/core/aurora-chat-ui-response-algorithm.js";

const diagram = {
  type: "diagram",
  title: "Task lifecycle",
  steps: [
    { title: "Capture", text: "Understand the request." },
    { title: "Plan", text: "Choose the right AURORA capability." },
    { title: "Execute", text: "Run the approved action." }
  ]
};
const reply = "Here is the workflow.\n\n```json\n" + JSON.stringify(diagram) + "\n```\n\nAURORA renders this using its own component system.";
const result = prepareAuroraChatUIResponse(reply);
assert.equal(result.visualBlocks.length, 1);
assert.equal(result.visualBlocks[0].type, "diagram");
assert.equal(result.visualBlocks[0].steps.length, 3);
assert.equal(result.visualBlocks[0].afterParagraph, 1, "visuals should retain their paragraph anchor");
assert.equal(result.text.trim().split(/\n\s*\n/).length, 2, "the text before and after a visual must both survive extraction");
const unanchored = prepareAuroraChatUIResponse("First paragraph.\n\nSecond paragraph.", [{ type: "status", title: "Supporting status", status: "info" }]);
assert.equal(unanchored.visualBlocks[0].afterParagraph, 1000, "unanchored visuals should be deferred to the end, not replace the opening text");

assert.match(result.text, /Here is the workflow/);
assert.match(result.text, /AURORA renders this/);
assert.doesNotMatch(result.text, /\x60{3}json/);
const bareReply = "This is the workflow:\n" + JSON.stringify(diagram) + "\nAURORA created this card itself.";
const bareResult = prepareAuroraChatUIResponse(bareReply);
assert.equal(bareResult.visualBlocks.length, 1);
assert.match(bareResult.text, /This is the workflow/);
assert.match(bareResult.text, /AURORA created this card itself/);
assert.doesNotMatch(bareResult.text, /"type"\\s*:\\s*"diagram"/);

assert.equal(result.diagnostics.protocolOwnedBy, "AURORA");

const ordinaryCode = prepareAuroraChatUIResponse("```json\n{ \"hello\": \"world\" }\n```");
assert.equal(ordinaryCode.visualBlocks.length, 0);
assert.match(ordinaryCode.text, /hello/);

const supplied = prepareAuroraChatUIResponse("A simple answer.", [{ type: "status", title: "Connected", status: "live" }]);
assert.equal(supplied.visualBlocks.length, 1);
assert.equal(supplied.outputPlan.kind, "conversation");
console.log("AURORA provider-independent chat UI response algorithm tests passed.");


const cardOnly = prepareAuroraChatUIResponse("", [{ type: "card", title: "Photosynthesis", description: "Plants convert light energy into chemical energy." }]);
assert.match(cardOnly.text, /visual summary for Photosynthesis/i, "a visual-only payload must retain a readable text companion");
assert.match(cardOnly.text, /Plants convert light energy/);
assert.equal(cardOnly.diagnostics.companionTextAdded, true);
const textAndCard = prepareAuroraChatUIResponse("Photosynthesis converts light into stored chemical energy.", [{ type: "card", title: "Photosynthesis" }]);
assert.equal(textAndCard.text, "Photosynthesis converts light into stored chemical energy.", "existing prose must never be replaced by a card companion");
assert.equal(textAndCard.diagnostics.companionTextAdded, false);
