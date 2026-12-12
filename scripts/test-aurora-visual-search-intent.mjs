import assert from "node:assert/strict";
import { buildAuroraVisualSearchPrompt, cleanVisualSubject } from "../src/core/aurora-visual-search-intent.js";

assert.equal(cleanVisualSubject("Okay naww give me a pic of the blue sky"), "blue sky");
assert.equal(
  buildAuroraVisualSearchPrompt("Okay naww give me a pic of the blue sky"),
  "clear blue sky landscape photograph, daytime, natural sunlight"
);
assert.equal(
  buildAuroraVisualSearchPrompt("Hey Aurora, please show me pictures of a red panda"),
  "red panda photograph, high-quality natural visual"
);
assert.equal(
  buildAuroraVisualSearchPrompt("Can you find me an image of the human heart diagram?"),
  "clear educational human heart diagram diagram, labelled illustration"
);
assert.ok(!buildAuroraVisualSearchPrompt("Okay naww give me a pic of the blue sky").includes("Okay"));
console.log("AURORA semantic visual search tests passed.");
