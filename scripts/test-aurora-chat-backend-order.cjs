const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const source = readFileSync(path.join(__dirname, "../api/chat.js"), "utf8");
const mediaDeclaration = "const hasMedia = body.messages.some((m) => m && m.media);";
const declarationIndex = source.indexOf(mediaDeclaration);
const payloadIndex = source.indexOf("const payload = {");

assert.notEqual(declarationIndex, -1, "Chat handler must declare the media attachment flag.");
assert.notEqual(payloadIndex, -1, "Chat handler must construct its provider payload.");
assert.ok(declarationIndex < payloadIndex, "Media attachment flag must be declared before payload generation reads it.");
assert.equal(source.split(mediaDeclaration).length - 1, 1, "Chat handler must have exactly one media flag declaration.");
assert.match(source, /const wantsRichArtifact\s*=\s*\//, "Artifact requests must be recognised for an expanded output budget.");
assert.match(source, /const responseTokenLimit\\s*=\\s*wantsRichArtifact\\s*\\?\\s*12288\\s*:\\s*hasMedia\\s*\\?\\s*8192\\s*:\\s*1200/, "Rich artifacts must receive the expanded output-token budget and media must retain its larger budget.");
assert.match(source, /maxOutputTokens:\s*responseTokenLimit/, "Gemini must use the adaptive response-token budget.");
assert.match(source, /max_completion_tokens:\s*responseTokenLimit/, "Groq must use the adaptive response-token budget.");
assert.match(source, /max_tokens:\s*responseTokenLimit/, "OpenRouter must use the adaptive response-token budget.");

console.log("AURORA chat backend initialization-order checks passed.");
