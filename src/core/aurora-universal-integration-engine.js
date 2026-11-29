/**
 * AURORA Universal Integration Engine.
 *
 * One consent-first control plane for all supported connection transports.
 * It stores connection metadata only. Secrets, tokens, browser sessions and
 * native handles remain inside trusted platform adapters.
 */
import { readStoredJson } from "./aurora-storage-guard.js";

const KEY = "aurora-universal-integrations-v1";
const ID = /^[a-z][a-z0-9_.-]{2,64}$/;
const TRANSPORTS = Object.freeze({
  mcp: { label: "MCP server", remote: true },
  rest: { label: "REST API", remote: true },
  oauth: { label: "OAuth / SDK", remote: true },
  webhook: { label: "Webhook", remote: true },
  browser: { label: "Browser session", remote: false },
  android: { label: "Android native bridge", remote: false },
  local: { label: "Local execution bridge", remote: false },
  realtime: { label: "WebSocket / realtime", remote: true }
});
const MAX_CONNECTIONS = 60;
const MAX_SCOPES = 30;
const MAX_CAPABILITIES = 60;

function createAuroraUniversalIntegrationEngine(options = {}) {
  const storage = options.storage === undefined ? globalThis.localStorage : options.storage;
  const adapters = new Map();
  const now = options.now || (() => new Date().toISOString());
  const executeCapability = options.executeCapability;
  const getCapabilities = options.getCapabilities || (() => []);
  const events = options.events;
  function read() {
    return readStoredJson(storage, KEY, [], value =>
      Array.isArray(value) && value.length <= MAX_CONNECTIONS && value.every(item =>
        item && ID.test(String(item.id || "")) &&
        typeof item.name === "string" &&
        Object.hasOwn(TRANSPORTS, item.transport) &&
        ["connected", "disconnected", "error"].includes(item.status) &&
        Array.isArray(item.scopes) && item.scopes.length <= MAX_SCOPES &&
        Array.isArray(item.capabilities) && item.capabilities.length <= MAX_CAPABILITIES &&
        item.credentialsStored === false &&
        typeof item.updatedAt === "string"
      ), "AURORA universal integrations");
  }
  function write(items) {
    if (!storage?.setItem) throw new Error("Integration metadata storage is unavailable.");
    storage.setItem(KEY, JSON.stringify(items.slice(-MAX_CONNECTIONS)));
  }
  function validate(manifest) {
    if (!manifest || !ID.test(String(manifest.id || ""))) throw new Error("Integration ID is invalid.");
    const name = String(manifest.name || "").trim();
    if (!name || name.length > 100) throw new Error("Integration name is required (maximum 100 characters).");
    const transport = String(manifest.transport || "");
    const definition = TRANSPORTS[transport];
    if (!definition) throw new Error("Unsupported integration transport.");
    let endpoint = "";
    if (definition.remote && transport !== "oauth") {
      let url;
      try { url = new URL(String(manifest.endpoint || "")); } catch { throw new Error("This transport requires a valid HTTPS endpoint."); }
      if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new Error("Remote integration endpoints must use HTTPS and cannot embed credentials or fragments.");
      endpoint = url.href;
    } else if (transport === "oauth" && manifest.endpoint) {
      let url;
      try { url = new URL(String(manifest.endpoint)); } catch { throw new Error("OAuth provider URL is invalid."); }
      if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new Error("OAuth provider URLs must use HTTPS without embedded credentials or fragments.");
      endpoint = url.href;
    }
    const scopes = [...new Set((Array.isArray(manifest.scopes) ? manifest.scopes : []).map(x => String(x).trim()).filter(Boolean))];
    if (scopes.length > MAX_SCOPES || scopes.some(x => x.length > 120)) throw new Error("Integration scopes are invalid.");
    const capabilities = [...new Set((Array.isArray(manifest.capabilities) ? manifest.capabilities : []).map(String))];
    if (!capabilities.length || capabilities.length > MAX_CAPABILITIES) throw new Error("Select between one and sixty AURORA capabilities.");
    const known = new Set(getCapabilities().map(item => item.id));
    const unknown = capabilities.filter(id => !known.has(id));
    if (unknown.length) throw new Error("Integration requests unknown AURORA capabilities: " + unknown.join(", "));
    return Object.freeze({
      id: String(manifest.id), name, transport, endpoint,
      description: String(manifest.description || "").slice(0, 500),
      scopes, capabilities, version: String(manifest.version || "1").slice(0, 40)
    });
  }
  function registerAdapter(id, adapter) {
    if (!ID.test(String(id)) || !adapter || typeof adapter.connect !== "function" || typeof adapter.disconnect !== "function" || typeof adapter.testConnection !== "function") {
      throw new Error("Trusted integration adapters must implement testConnection, connect and disconnect.");
    }
    adapters.set(String(id), adapter);
    return true;
  }
  function preview(manifest) {
    const value = validate(manifest);
    return Object.freeze({
      ...value, transportLabel: TRANSPORTS[value.transport].label,
      status: "approval_required", credentialsStored: false,
      note: "Review the endpoint, requested scopes and capabilities. Credentials remain inside the trusted platform adapter."
    });
  }
  async function testConnection(manifest) {
    const value = validate(manifest);
    const adapter = adapters.get(value.id);
    if (!adapter) return Object.freeze({ id: value.id, tested: false, reachable: false, status: "adapter_needed", reason: "No trusted adapter is installed for this integration." });
    try {
      const result = await adapter.testConnection({ ...value, scopes: [...value.scopes], capabilities: [...value.capabilities] });
      const reachable = result?.reachable === true;
      return Object.freeze({
        id: value.id, tested: true, reachable,
        status: reachable ? "reachable" : "unreachable",
        detail: String(result?.detail || (reachable ? "Adapter handshake succeeded." : "Adapter did not confirm connectivity.")).slice(0, 240)
      });
    } catch {
      return Object.freeze({ id: value.id, tested: true, reachable: false, status: "unreachable", detail: "The adapter connection check failed." });
    }
  }
  async function connect(manifest, decision = {}) {
    const value = validate(manifest);
    if (decision.approved !== true || decision.consent !== true) throw Object.assign(new Error("Explicit approval and scope consent are required."), { code: "CONSENT_REQUIRED" });
    const adapter = adapters.get(value.id);
    if (!adapter) throw Object.assign(new Error("No trusted adapter is installed for " + value.name + "."), { code: "INTEGRATION_ADAPTER_UNAVAILABLE" });
    const check = await testConnection(value);
    if (!check.reachable) throw Object.assign(new Error(check.detail), { code: "INTEGRATION_UNREACHABLE" });
    let result;
    try {
      result = await adapter.connect({ ...value, scopes: [...value.scopes], capabilities: [...value.capabilities], consented: true });
    } catch {
      throw Object.assign(new Error("The integration adapter could not complete authorization."), { code: "INTEGRATION_CONNECT_FAILED" });
    }
    if (result?.connected !== true) throw Object.assign(new Error("The adapter did not confirm an authenticated connection."), { code: "INTEGRATION_CONNECT_UNCONFIRMED" });
    const record = {
      ...value, status: "connected", connectedAt: now(), updatedAt: now(),
      accountLabel: String(result.accountLabel || "").slice(0, 120),
      credentialsStored: false
    };
    write([...read().filter(item => item.id !== value.id), record]);
    events?.publish?.("integration.connected", { integrationId: value.id, transport: value.transport, scopes: value.scopes }, { source: "universal_integration_engine" });
    return publicRecord(record);
  }
  async function disconnect(id) {
    const record = read().find(item => item.id === String(id) && item.status === "connected");
    if (!record) return false;
    const adapter = adapters.get(record.id);
    if (!adapter) throw new Error("The trusted adapter is unavailable; connection state cannot safely be revoked.");
    await adapter.disconnect();
    write(read().filter(item => item.id !== record.id));
    events?.publish?.("integration.disconnected", { integrationId: record.id }, { source: "universal_integration_engine" });
    return true;
  }
  async function invoke(integrationId, capabilityId, input = {}) {
    const item = read().find(entry => entry.id === String(integrationId) && entry.status === "connected");
    if (!item) throw new Error("A connected integration was not found.");
    if (!item.capabilities.includes(String(capabilityId))) throw new Error("This integration was not granted that capability.");
    if (typeof executeCapability !== "function") throw new Error("The AURORA Action Engine is unavailable.");
    return executeCapability({ capabilityId: String(capabilityId), input: input && typeof input === "object" ? input : {}, requestedBy: "integration:" + item.id });
  }
  function publicRecord(item) {
    return Object.freeze({ ...item, scopes: [...item.scopes], capabilities: [...item.capabilities], credentialsStored: false });
  }
  function list() { return read().map(publicRecord); }
  function status() {
    const items = read();
    return Object.freeze({
      total: items.length,
      connected: items.filter(item => item.status === "connected").length,
      adapters: adapters.size,
      supportedTransports: Object.keys(TRANSPORTS)
    });
  }
  return Object.freeze({
    transports: () => Object.entries(TRANSPORTS).map(([id, value]) => ({ id, ...value })),
    preview, registerAdapter, testConnection, connect, disconnect, invoke, list, status
  });
}

export { createAuroraUniversalIntegrationEngine, TRANSPORTS as AURORA_INTEGRATION_TRANSPORTS };
