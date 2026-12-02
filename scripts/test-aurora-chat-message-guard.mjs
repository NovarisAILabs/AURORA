import assert from "node:assert/strict";
import { prepareAuroraApiMessages, MAX_CHAT_MESSAGE_CHARS, ARTIFACT_HISTORY_NOTE } from "../src/core/aurora-chat-message-guard.js";

const hugeArtifact = "<aurora-artifact><kind>web_app</kind><files>" + "x".repeat(12000) + "</files></aurora-artifact>";
const prepared = prepareAuroraApiMessages([
  { role: "user", content: "Create a pet shop app" },
  { role: "assistant", content: hugeArtifact, artifact: { files: [{ path: "index.html" }] } },
  { role: "user", content: "Create a web broker app" }
]);
assert.equal(prepared.length, 3);
assert.ok(prepared.every(message => typeof message.content === "string" && message.content.length <= MAX_CHAT_MESSAGE_CHARS));
assert.match(prepared[1].content, /Previous generated artifact omitted/);
assert.ok(!prepared[1].content.includes("<aurora-artifact>"));
assert.equal(prepared[2].content, "Create a web broker app");
assert.ok(!("artifact" in prepared[1]));

const shortened = prepareAuroraApiMessages([{ role: "user", content: "a".repeat(7000) }]);
assert.ok(shortened[0].content.length <= 6000);
assert.match(shortened[0].content, /shortened to fit/i);

const sanitised = prepareAuroraApiMessages([
  { role: "system", content: "system prompt" },
  { role: "tool", content: "tool result" },
  { role: "user", content: "   " },
  { role: "assistant", content: 42 },
  { role: "user", text: "Continue the broker app" }
]);
assert.deepEqual(sanitised, [{ role: "user", content: "Continue the broker app" }]);

const many = prepareAuroraApiMessages(Array.from({ length: 25 }, (_, i) => ({ role: "user", content: "Message " + i })));
assert.equal(many.length, 20);
assert.equal(many[0].content, "Message 5");
assert.equal(many.at(-1).content, "Message 24");

const bounded = prepareAuroraApiMessages([{ role: "user", content: "x".repeat(5000) }], 1000);
assert.equal(bounded[0].content.length, 1000);
assert.ok(ARTIFACT_HISTORY_NOTE.length > 20);

console.log("AURORA chat message guard tests passed.");
