import assert from "node:assert/strict";
import fs from "node:fs";

const media = fs.readFileSync("src/media.ts", "utf8");
const index = fs.readFileSync("src/index.ts", "utf8");
const wrangler = fs.readFileSync("wrangler.jsonc", "utf8");
const ui = fs.readFileSync("../../src/components/CreativeLearningWorkspace.jsx", "utf8");

for (const token of [
  "GEMINI_IMAGE_FREE_TIER_ENABLED", "@cf/black-forest-labs/flux-2-klein-9b",
  "gemini-3.1-flash-image", "referenceImages", "buildImagePrompt",
  "enhancePrompt", "variation", "AbortSignal.timeout(90000)",
  "MAX_REQUEST_BYTES", "freeOnly: true", "input_image_", "detectImageMime", "image/png", "image/jpeg", "image/webp"
]) assert.ok(media.includes(token), "Image engine contract missing: " + token);

assert.match(index, /url\.pathname === "\/api\/media-generate"[\s\S]{0,220}handleMediaGenerate\(request, env\)/);
assert.match(wrangler, /"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"/);
for (const token of ["Reference image", "Edit image", "Create variation", "enhancePrompt:true", "/api/media-generate"]) {
  assert.ok(ui.includes(token), "Image creator UI contract missing: " + token);
}
assert.ok(!ui.includes("GEMINI_API_KEY"), "Provider secrets must never reach the browser.");
console.log("AURORA free-first image generation and editing contracts passed.");

const health = fs.readFileSync("src/index.ts", "utf8");
for (const token of ["imageGenerationStatus", "eligibleProviderCandidates", "freeOnly: true", "readinessMeaning"]) {
  assert.ok(health.includes(token), "Provider readiness diagnostic missing: " + token);
}
const liveSmoke = fs.readFileSync("scripts/test-image-generation-deployed.mjs", "utf8");
for (const token of ["AURORA_IMAGE_SMOKE_TOKEN", "AUTH_REQUIRED", "freeOnly", "AURORA_IMAGE_SMOKE_EDIT", "image/png", "image/jpeg", "image/webp"]) {
  assert.ok(liveSmoke.includes(token), "Live image smoke-test contract missing: " + token);
}
