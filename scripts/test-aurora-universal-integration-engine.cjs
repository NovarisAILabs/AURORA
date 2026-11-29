const assert = require("node:assert/strict");
(async () => {
  const { createAuroraUniversalIntegrationEngine, AURORA_INTEGRATION_TRANSPORTS } = await import("../src/core/aurora-universal-integration-engine.js");
  const data = new Map();
  const storage = { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value) };
  const calls = [];
  const engine = createAuroraUniversalIntegrationEngine({
    storage, getCapabilities: () => [{ id: "files.read" }, { id: "calendar.read" }],
    executeCapability: async request => ({ status: "completed", request }),
    now: () => "2026-11-29T00:00:00.000Z"
  });
  assert.equal(Object.keys(AURORA_INTEGRATION_TRANSPORTS).length, 8);
  assert.deepEqual(engine.transports().map(x => x.id), ["mcp","rest","oauth","webhook","browser","android","local","realtime"]);
  const base = { id: "demo.integration", name: "Demo Integration", transport: "rest", endpoint: "https://api.example.com/v1", scopes: ["files.read"], capabilities: ["files.read"] };
  assert.equal(engine.preview(base).status, "approval_required");
  assert.equal((await engine.testConnection(base)).status, "adapter_needed");
  assert.throws(() => engine.preview({ ...base, endpoint: "http://api.example.com" }), /HTTPS/);
  assert.throws(() => engine.preview({ ...base, capabilities: ["unknown.capability"] }), /unknown/);
  assert.throws(() => engine.preview({ ...base, endpoint: "https://user:pass@example.com" }), /HTTPS/);
  assert.equal(await engine.disconnect(base.id), false);
  engine.registerAdapter(base.id, {
    async testConnection(input) { calls.push(["test", input.transport]); return { reachable: true, detail: "Mock handshake passed" }; },
    async connect(input) { calls.push(["connect", input.scopes]); return { connected: true, accountLabel: "Demo account", accessToken: "must-not-be-stored" }; },
    async disconnect() { calls.push(["disconnect"]); }
  });
  assert.equal((await engine.testConnection(base)).reachable, true);
  await assert.rejects(() => engine.connect(base, { approved: true }), /approval and scope consent/);
  const connected = await engine.connect(base, { approved: true, consent: true });
  assert.equal(connected.status, "connected");
  assert.equal(connected.credentialsStored, false);
  assert.equal(JSON.stringify(engine.list()).includes("must-not-be-stored"), false);
  assert.equal((await engine.invoke(base.id, "files.read", { path: "docs" })).status, "completed");
  await assert.rejects(() => engine.invoke(base.id, "calendar.read"), /not granted/);
  assert.equal(engine.status().connected, 1);
  assert.equal(await engine.disconnect(base.id), true);
  assert.equal(engine.status().connected, 0);
  assert.deepEqual(calls.map(x => x[0]), ["test","test","test","connect","disconnect"]);
  const android = { id: "android.bridge", name: "Android Bridge", transport: "android", capabilities: ["files.read"] };
  assert.equal(engine.preview(android).transport, "android");
  const local = { id: "local.bridge", name: "Local Bridge", transport: "local", capabilities: ["files.read"] };
  assert.equal(engine.preview(local).transport, "local");
  console.log("AURORA Universal Integration Engine tests passed: 8 transports, adapter handshake, consent, scope isolation, secret isolation and revocation.");
})().catch(error => { console.error(error); process.exitCode = 1; });
