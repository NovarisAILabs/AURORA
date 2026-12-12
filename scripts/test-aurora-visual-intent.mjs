import assert from "node:assert/strict";
import { parseAuroraVisualIntent } from "../src/core/aurora-visual-intent.js";

const cases = [
  ["Okay naww give me a pic of the blue sky", "blue sky"],
  ["Show me pictures of photosynthesis", "photosynthesis"],
  ["Please find images for the water cycle", "the water cycle"],
  ["Aurora, can you show me a diagram of the human heart?", "the human heart"],
  ["I want photos of Lagos", "Lagos"]
];
for (const [input, expected] of cases) {
  const parsed = parseAuroraVisualIntent(input);
  assert.ok(parsed, "Expected visual intent for: " + input);
  assert.equal(parsed.query, expected, "Unexpected normalized query for: " + input);
}
assert.equal(parseAuroraVisualIntent("Why does the sky look blue?"), null);
assert.equal(parseAuroraVisualIntent("Okay naww"), null);
console.log("AURORA visual-intent tests passed.");
