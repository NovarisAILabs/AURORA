const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
(async () => {
  const { resolveAuroraApiUrl } = await import("../src/lib/aurora-api-config.js");
  assert.equal(resolveAuroraApiUrl("/api/chat", { baseUrl: "https://aurora-api.example.workers.dev" }), "https://aurora-api.example.workers.dev/api/chat");
  assert.equal(resolveAuroraApiUrl("api/search", { baseUrl: "https://aurora-api.example.workers.dev/" }), "https://aurora-api.example.workers.dev/api/search");
  assert.equal(resolveAuroraApiUrl("/api/chat", { isNative: true }), "https://aurora-ten-gold.vercel.app/api/chat");
  assert.equal(resolveAuroraApiUrl("/api/chat", { isNative: false }), "/api/chat");
  assert.equal(resolveAuroraApiUrl("/api/chat", { baseUrl: "javascript:alert(1)", isNative: true }), "https://aurora-ten-gold.vercel.app/api/chat");
  assert.equal(resolveAuroraApiUrl("/api/chat", { baseUrl: "https://user:pass@example.com", isNative: false }), "/api/chat");
  assert.equal(resolveAuroraApiUrl("/api/chat", { baseUrl: "https://example.com/api", isNative: false }), "/api/chat");
  assert.equal(resolveAuroraApiUrl("/api/chat", { baseUrl: "http://localhost:8787", isNative: false }), "http://localhost:8787/api/chat");
  const chatHandler = readFileSync(new URL("../cloudflare/aurora-api/src/chat.ts", `file://${__filename}`), "utf8");
  assert.match(chatHandler, /failures\.length>0&&failures\.every\(x=>x\.status===429\)/, "HTTP 429 must mean every attempted provider was rate-limited");
  assert.match(chatHandler, /lastFailure\?\.category===\x27rate_limit\x27\?\x27provider_unavailable\x27/, "a single rate-limited fallback must not mask other provider failures");
  console.log("AURORA API routing and provider fallback status tests passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
