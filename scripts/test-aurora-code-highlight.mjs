import assert from "node:assert/strict";
import { highlightAuroraCode } from "../src/core/aurora-code-highlight.js";
const tokens = highlightAuroraCode('const answer = "hello"; // note', "js");
assert.ok(tokens.some(token => token.type === "keyword" && token.value === "const"));
assert.ok(tokens.some(token => token.type === "string" && token.value === '"hello"'));
assert.ok(tokens.some(token => token.type === "comment" && token.value === "// note"));
assert.equal(highlightAuroraCode("plain text", "unknown"), null);
console.log("AURORA deferred code-highlighting contracts passed.");
