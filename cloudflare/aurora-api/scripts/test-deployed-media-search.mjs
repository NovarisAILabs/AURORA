import assert from "node:assert/strict";

const rawOrigin = (process.env.AURORA_WORKER_URL || "").trim();
if (!rawOrigin) {
  console.error("Set AURORA_WORKER_URL to the deployed Worker HTTPS origin.");
  process.exit(2);
}
let origin;
try {
  const parsed = new URL(rawOrigin);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
      parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("AURORA_WORKER_URL must be a bare HTTPS origin.");
  }
  origin = parsed.origin;
} catch (error) {
  console.error("AURORA_WORKER_URL must be a bare HTTPS origin.");
  process.exit(2);
}

const timeoutMs = Number(process.env.AURORA_MEDIA_SMOKE_TIMEOUT_MS || 45000);
if (!Number.isInteger(timeoutMs) || timeoutMs < 5000 || timeoutMs > 90000) {
  console.error("AURORA_MEDIA_SMOKE_TIMEOUT_MS must be between 5000 and 90000.");
  process.exit(2);
}

async function getJson(path) {
  const response = await fetch(new URL(path, origin), {
    headers: { Accept: "application/json", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "error"
  });
  const raw = await response.text();
  let body;
  try { body = JSON.parse(raw); }
  catch { throw new Error(path + " returned non-JSON content (HTTP " + response.status + ")."); }
  assert.equal(response.status, 200, path + " should return HTTP 200");
  assert.ok(body && typeof body === "object" && !Array.isArray(body), path + " should return a JSON object");
  return body;
}

async function search(query, type = "all") {
  const url = new URL("/api/media-search", origin);
  url.searchParams.set("q", query);
  url.searchParams.set("type", type);
  const body = await getJson(url.pathname + url.search);
  assert.equal(body.query, query, "API should echo the normalized query");
  assert.equal(body.type, type, "API should echo the requested media type");
  assert.ok(Array.isArray(body.intents), "Search response should expose detected intents");
  assert.ok(Array.isArray(body.searchQueries), "Search response should expose expanded queries");
  assert.ok(Array.isArray(body.results), "Search response should expose results");
  assert.ok(Array.isArray(body.failedProviders), "Search response should expose failed providers");
  assert.ok(Array.isArray(body.providerErrors), "Search response should expose bounded provider diagnostics");
  assert.ok(Array.isArray(body.providerPlan?.attempted), "Search response should expose providers actually attempted");
  assert.ok(Array.isArray(body.providerPlan?.used), "Search response should expose providers that returned retained results");
  for (const item of body.results) {
    assert.ok(item && typeof item === "object", "Each media result must be an object");
    assert.ok(["image", "video"].includes(item.kind), "Each result must declare image or video kind");
    for (const field of ["previewUrl", "downloadUrl", "pageUrl"]) {
      const value = new URL(item[field]);
      assert.equal(value.protocol, "https:", "Media URLs must use HTTPS: " + field);
    }
    assert.ok(item.provider, "Each result must identify its provider");
    assert.ok(item.license, "Each result must carry rights guidance");
  }
  return body;
}

const providers = await getJson("/api/media-search?mode=providers");
assert.equal(providers.keyHandling, "server-side-only", "Provider credentials must remain server-side");
assert.equal(providers.strategy, "free-first", "Free-first provider strategy must remain active");
assert.ok(providers.providers && typeof providers.providers === "object", "Provider availability must be reported");

const imageOnly = await search("African architecture", "all");
assert.ok(imageOnly.intents.includes("architecture"), "Architecture intent should be detected");
assert.ok(!imageOnly.intents.includes("video"), "Image-only wording must not infer video intent");
assert.ok(!imageOnly.providerPlan.attempted.some(id => /video/i.test(id)),
  "Image-only requests must not invoke video providers");
assert.ok(imageOnly.results.every(item => item.kind === "image"),
  "Image-only requests must not return video assets");

const explicitVideo = await search("African architecture video footage", "all");
assert.ok(explicitVideo.intents.includes("architecture"), "Mixed request should preserve architecture intent");
assert.ok(explicitVideo.intents.includes("video"), "Explicit video wording should be detected");
assert.ok(explicitVideo.providerPlan.attempted.includes("wikimediaCommonsVideos"),
  "Explicit video requests should attempt Wikimedia Commons video search");
assert.ok(explicitVideo.providerPlan.attempted.includes("internetArchiveVideos"),
  "Explicit video requests should attempt Internet Archive video search");

console.log("AURORA live media-search smoke checks passed.");
console.log("Worker: " + origin);
console.log("Image-only request: " + imageOnly.results.length + " image result(s); video providers were not invoked.");
console.log("Explicit-video request: " + explicitVideo.results.length + " total result(s); video providers were invoked.");
console.log("Provider failures are reported as diagnostics and do not invalidate a structurally correct partial response.");
