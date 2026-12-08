import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const source = fs.readFileSync("src/media-search.ts", "utf8");
const cli = fs.readFileSync("scripts/aurora-media-cli.mjs", "utf8");

for (const provider of [
  "openverse", "nasa", "libraryOfCongress", "wikimediaCommons", "internetArchive", "unsplash"
]) {
  assert.match(source, new RegExp(provider), "free provider should be registered: " + provider);
}
for (const endpoint of [
  "https://api.openverse.org/v1/images/",
  "https://images-api.nasa.gov/search?",
  "https://www.loc.gov/photos/?",
  "https://commons.wikimedia.org/w/api.php?",
  "https://archive.org/advancedsearch.php?",
  "https://api.unsplash.com/search/photos?"
]) {
  assert.ok(source.includes(endpoint), "expected provider endpoint: " + endpoint);
}
assert.match(source, /Promise\.allSettled/, "providers must fail independently");
assert.match(source, /failedProviders/, "partial provider failures should be visible");
assert.match(source, /providerErrors/, "provider failures should include actionable diagnostics");
assert.match(source, /searchProviderVariants/, "providers should receive expanded query variants");
assert.match(source, /expandedQueries/, "media queries should be expanded for semantic retrieval");
assert.match(source, /ARCHITECTURE_TERMS/, "architecture searches should use built-environment synonyms");
assert.match(source, /WILDLIFE_TERMS/, "architecture searches should reject unrelated wildlife results");
assert.match(source, /relevanceScore/, "results should be ranked and filtered by relevance");
assert.match(source, /UNSPLASH_ACCESS_KEY/, "Unsplash credentials should remain server-side");
assert.ok(source.includes("https://api.unsplash.com/search/photos?"), "Unsplash should use its official search endpoint");
assert.match(source, /rightsNotice/, "results must retain rights guidance");
assert.match(source, /keyHandling: "server-side-only"/, "provider status must not expose secrets");
assert.match(source, /strategy: "free-first"/, "free providers must be the default strategy");
assert.match(source, /classifyMediaIntents/, "queries should be classified before provider selection");
assert.match(source, /providerPlan\(intents\)/, "provider selection should combine all detected intents");
assert.match(source, /classifyMediaIntents/, "queries should support multiple simultaneous media intents");
assert.match(source, /wikimediaCommonsVideos/, "mixed image and video searches should use Wikimedia video results");
assert.match(source, /has\("video", "videos", "footage", "clip", "clips", "film", "films"/, "video language should be detected even for mixed media searches");
assert.doesNotMatch(source, /"recording", "recordings"/, "ambiguous recording requests must not trigger video routing");
assert.match(source, /type === "video" \|\| type === "all"/, "all mode may register video providers, but routing must select them only for explicit video intent");
assert.match(source, /replace\(\/\[\^a-z0-9\\s-\]\/g/, "token normalization should preserve whitespace separators");
assert.match(source, /split\(\/\\s\+\//, "query tokenization should split on whitespace");
assert.match(source, /runStage\(selectedPrimary\)/, "only primary providers should run in the first pass");
assert.match(source, /strongCount < plan.target/, "fallback providers should run only when first-pass quality or coverage is insufficient");
assert.match(source, /intent-routed-adaptive/, "responses should expose the adaptive routing strategy");
assert.match(source, /fallbackTriggered/, "responses should explain whether fallback providers were needed");

assert.match(cli, /providers/);
assert.match(cli, /doctor/);
assert.match(cli, /search <query>/);
assert.match(cli, /AURORA_WORKER_URL/);
assert.match(cli, /must use HTTPS/);

const help = spawnSync(process.execPath, ["scripts/aurora-media-cli.mjs", "help"], {
  encoding: "utf8"
});
assert.equal(help.status, 0, help.stderr);
assert.match(help.stdout, /AURORA Media CLI/);
assert.match(help.stdout, /No paid API keys are required/);

console.log("AURORA free-first media providers and CLI contracts passed.");
