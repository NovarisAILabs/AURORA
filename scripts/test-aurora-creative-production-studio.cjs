const assert = require("node:assert/strict");
const fs = require("node:fs");

const worker = fs.readFileSync("cloudflare/aurora-api/src/index.ts", "utf8");
const adapters = fs.readFileSync("cloudflare/aurora-api/src/creative.ts", "utf8");
const studio = fs.readFileSync("src/components/CreativeProductionStudio.jsx", "utf8");
const workspace = fs.readFileSync("src/components/CreativeLearningWorkspace.jsx", "utf8");

assert.match(worker, /\/api\/creative-capabilities/);
assert.match(worker, /handleCreativeCapabilities/);
assert.match(worker, /handleCreativeVideoTask/);
assert.match(adapters, /image = auth && Boolean\(env\.GEMINI_API_KEY\)/);
assert.match(adapters, /voiceover = auth && voiceKey && voiceId/);
assert.match(worker, /handleCreativeGenerate/);
assert.match(adapters, /api\.dev\.runwayml\.com\/v1\/text_to_video/);
assert.match(adapters, /api\.dev\.runwayml\.com\/v1\/tasks/);
assert.match(adapters, /api\.elevenlabs\.io\/v1\/music/);
assert.match(adapters, /RUNWAY_API_KEY/);
assert.match(adapters, /ELEVENLABS_API_KEY/);
assert.match(adapters, /requireUser\(request, env, headers\)/);
assert.match(adapters, /credentialValuesExposed: false/);\nassert.match(adapters, /music = auth && voiceKey/);\nassert.match(adapters, /video = auth && Boolean\(env\.RUNWAY_API_KEY\)/);
assert.match(adapters, /status: image \? "configured" : "credentials-needed"/);

for (const token of [
  "AI image creator", "/api/media-generate", "Generate image", "Download image",
  "Text-to-speech voiceover", "/api/voice", "Generate voiceover", "Download MP3",
  "Video production planner", "Music composition planner", "Storyboard", "Generate video", "Generate music", "Check task status",
  "Save production brief to project", "Provider readiness", "adapter-pending"
]) assert.ok(studio.includes(token), "Creative Production Studio contract missing: " + token);

assert.ok(workspace.includes("CreativeProductionStudio"));
assert.ok(workspace.includes('tab==="studio"'));
assert.ok(workspace.includes("saveCreativeDraft"));
assert.ok(!studio.includes("GEMINI_API_KEY"));
assert.ok(!studio.includes("ELEVENLABS_API_KEY"));
assert.ok(!studio.includes("RUNWAY_API_KEY"));
assert.ok(!studio.includes("ELEVENLABS_API_KEY"));
console.log("AURORA Creative Production Studio contracts passed.");
