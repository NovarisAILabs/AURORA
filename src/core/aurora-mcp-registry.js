/**
 * Stage 6 — MCP connection control plane.
 * Stores server manifests only. Runtime adapters must be installed by the app;
 * remote manifests cannot provide executable code or arbitrary tool handlers.
 * All tool execution maps to a registered AURORA capability and Action Engine.
 */
const ID = /^[a-z][a-z0-9_.-]{2,48}$/;
const KEY = "aurora-mcp-registry-v1";
const PROTOCOL = "2025-03-26";
function createAuroraMcpRegistry({ storage = globalThis.localStorage, getCapabilities = () => [], actionEngine = null, events = null, now = () => new Date().toISOString() } = {}) {
  const adapters = new Map();
  function read() {
    try {
      const value = JSON.parse(storage?.getItem?.(KEY) || "[]");
      if (!Array.isArray(value) || value.length > 40 || !value.every(x => x && ID.test(String(x.id || "")) && typeof x.name === "string" && typeof x.endpoint === "string" && x.transport === "streamable-http" && x.protocolVersion === PROTOCOL && Array.isArray(x.capabilities) && x.capabilities.length <= 30 && x.status === "connected" && x.credentialsStored === false)) return [];
      return value;
    } catch { return []; }
  }
  function write(items) {
    if (!storage?.setItem) throw new Error("MCP registry storage is unavailable.");
    storage.setItem(KEY, JSON.stringify(items.slice(-40)));
  }
  function validate(manifest) {
    const id = String(manifest?.id || "").toLowerCase();
    if (!ID.test(id)) throw new Error("MCP server ID is invalid.");
    const name = String(manifest.name || "").trim();
    if (!name || name.length > 100) throw new Error("MCP server name is required.");
    let url;
    try { url = new URL(String(manifest.endpoint || "")); } catch { throw new Error("MCP endpoint must be a valid URL."); }
    if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new Error("MCP endpoints must use HTTPS and cannot contain embedded credentials or fragments.");
    const transport = manifest.transport || "streamable-http";
    if (transport !== "streamable-http") throw new Error("Only MCP Streamable HTTP transport is supported.");
    const protocolVersion = manifest.protocolVersion || PROTOCOL;
    if (protocolVersion !== PROTOCOL) throw new Error("Unsupported MCP protocol version.");
    const requested = [...new Set((Array.isArray(manifest.capabilities) ? manifest.capabilities : []).map(String))];
    if (!requested.length || requested.length > 30) throw new Error("Select between one and thirty AURORA capabilities.");
    const known = new Set(getCapabilities().map(x => x.id));
    if (requested.some(id => !known.has(id))) throw new Error("MCP server requested an unknown AURORA capability.");
    return { id, name, endpoint: url.href, transport, protocolVersion, capabilities: requested };
  }
  function registerAdapter(id, adapter) {
    if (!ID.test(String(id)) || !adapter || typeof adapter.connect !== "function" || typeof adapter.disconnect !== "function") throw new Error("A trusted application MCP adapter is required.");
    adapters.set(String(id), adapter);
    return true;
  }
  function preview(manifest) {
    const item = validate(manifest);
    return Object.freeze({ ...item, status: "approval_required", credentialsStored: false, note: "Review the endpoint, protocol and capability list. Credentials stay inside the trusted adapter." });
  }
  async function connect(manifest, decision = {}) {
    const item = validate(manifest);
    if (decision.approved !== true || decision.consent !== true) throw Object.assign(new Error("Explicit approval and scope consent are required."), { code: "CONSENT_REQUIRED" });
    const adapter = adapters.get(item.id);
    if (!adapter) throw Object.assign(new Error("No trusted MCP adapter is configured for this server."), { code: "MCP_ADAPTER_UNAVAILABLE" });
    const result = await adapter.connect({ endpoint: item.endpoint, transport: item.transport, protocolVersion: item.protocolVersion, capabilities: [...item.capabilities] });
    if (result?.connected !== true) throw new Error("MCP adapter did not confirm the connection.");
    const record = { ...item, status: "connected", connectedAt: now(), accountLabel: String(result.accountLabel || "").slice(0,100), credentialsStored: false };
    write([...read().filter(x => x.id !== item.id), record]);
    events?.publish?.("mcp.connected", { serverId: item.id, capabilities: item.capabilities }, { source: "mcp_registry" });
    return Object.freeze({ ...record });
  }
  async function disconnect(id) {
    const record = read().find(x => x.id === String(id));
    if (!record) return false;
    const adapter = adapters.get(record.id);
    if (!adapter) throw new Error("The trusted adapter is unavailable; cannot safely revoke this connection.");
    await adapter.disconnect();
    write(read().filter(x => x.id !== record.id));
    events?.publish?.("mcp.disconnected", { serverId: record.id }, { source: "mcp_registry" });
    return true;
  }
  async function invoke(serverId, capabilityId, input = {}) {
    const server = read().find(x => x.id === String(serverId));
    if (!server) throw new Error("Connected MCP server was not found.");
    if (!server.capabilities.includes(String(capabilityId))) throw new Error("Capability was not approved for this MCP connection.");
    if (!actionEngine?.execute) throw new Error("AURORA Action Engine is unavailable.");
    return actionEngine.execute({ capabilityId: String(capabilityId), input: input && typeof input === "object" ? input : {}, requestedBy: "mcp:" + server.id });
  }
  return Object.freeze({ preview, registerAdapter, connect, disconnect, invoke, list: () => read().map(x => Object.freeze({ ...x, capabilities: [...x.capabilities], credentialsStored: false })), status: () => ({ total: read().length, connected: read().length, adapters: adapters.size, protocolVersion: PROTOCOL }) });
}
export { createAuroraMcpRegistry, PROTOCOL as AURORA_MCP_PROTOCOL_VERSION };
