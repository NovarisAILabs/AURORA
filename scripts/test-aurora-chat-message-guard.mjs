import assert from "node:assert/strict";
import { prepareAuroraApiMessages, MAX_CHAT_MESSAGE_CHARS } from "../src/core/aurora-chat-message-guard.js";

const hugeArtifact = "<aurora-artifact><kind>web-app</kind><files>" + "x".repeat(12000) + "</files></aurora-artifact>";
const prepared = prepareAuroraApiMessages([
  { role: "user", content: "Create a pet shop app" },
  { role: "assistant", content: hugeArtifact, artifact: { files: [{ path: "index.html" }] } },
  { role: "user", content: "Create a web broker app" }
]);
assert.equal(prepared.length, 3);
assert.ok(prepared.every(message => typeof message.content === "string" && message.content.length <= MAX_CHAT_MESSAGE_CHARS));
assert.match(prepared[1].content, /retained in the AURORA workspace/i);
assert.equal(prepared[2].content, "Create a web broker app");
assert.ok(!("artifact" in prepared[1]));

const shortened = prepareAuroraApiMessages([{ role: "user", content: "a".repeat(7000) }]);
assert.ok(shortened[0].content.length <= 6000);
assert.match(shortened[0].content, /shortened to fit/i);

const invalid = prepareAuroraApiMessages([{ role: "tool", content: "ignore" }, null, { role: "assistant", content: 42 }]);
assert.equal(invalid.length, 1);
assert.equal(invalid[0].content, "42");
console.log("AURORA chat message guard tests passed.");
