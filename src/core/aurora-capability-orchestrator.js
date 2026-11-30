/**
 * AURORA Capability Intelligence — unified, read-only discovery and routing.
 * It indexes real registered capabilities and provider surfaces. Discovery
 * never invents adapters, grants permissions, or executes actions.
 */
const MAX_QUERY = 4000;
const MAX_RESULTS = 30;
const TERMS = Object.freeze({
  development: ["build","website","web app","code","debug","repository","developer","program"],
  research: ["research","search","investigate","sources","latest","find information"],
  writing: ["write","draft","document","letter","report","summarise","summary"],
  learning: ["learn","study","explain","teach","quiz","school","homework"],
  media: ["image","picture","illustration","design","creative","visual"],
  data: ["spreadsheet","analyse","analyze","data","chart","graph","statistics"],
  productivity: ["calendar","schedule","remind","task","organise","organize","plan"],
  integrations: ["connect","google drive","github","mcp","integration","external service"],
  memory: ["remember","memory","saved","recall","forget"]
});
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || min));
function createAuroraCapabilityOrchestrator(options = {}) {
  const actionEngine = options.actionEngine;
  if (!actionEngine || typeof actionEngine.listCapabilities !== "function" || typeof actionEngine.getAvailability !== "function") throw new TypeError("Capability orchestration requires the shared AURORA Action Engine.");
  const { agents, extensions, integrations, mcp, workflows } = options;
  const now = options.now || (() => new Date().toISOString());
  function snapshot() {
    const capabilities = actionEngine.listCapabilities().map(item => ({
      id: String(item.id), name: String(item.label || item.id), description: String(item.description || ""),
      category: String(item.category || "general"), risk: String(item.risk || "low"),
      approvalRequired: item.approvalRequired === true, source: "action_engine", availability: "registered"
    }));
    const agentItems = (agents?.list?.() || []).map(item => ({
      id: "agent:" + item.id, name: item.name, description: item.description || "", category: "agents",
      source: "agent_registry", availability: item.status === "available" ? "registered" : String(item.status || "unknown"),
      agentId: item.id, risk: "low", approvalRequired: false
    }));
    const extensionItems = (extensions?.list?.() || []).map(item => ({
      id: "extension:" + item.id, name: item.name, description: item.description || "", category: "extensions",
      source: "extension_registry", availability: item.status === "installed" ? "installed" : "disabled",
      capabilityIds: [...(item.capabilities || [])], risk: "varies", approvalRequired: true
    }));
    const integrationItems = (integrations?.list?.() || []).map(item => ({
      id: "integration:" + item.id, name: item.name, description: item.description || "", category: "integrations",
      source: "integration_registry", availability: item.status, capabilityIds: [...(item.capabilities || [])],
      transport: item.transport, risk: "varies", approvalRequired: true
    }));
    const mcpItems = (mcp?.list?.() || []).map(item => ({
      id: "mcp:" + item.id, name: item.name || item.id, description: item.description || "Registered MCP server",
      category: "integrations", source: "mcp_registry", availability: item.status || "registered",
      risk: "varies", approvalRequired: true
    }));
    const workflowItems = (workflows?.list?.() || []).map(item => ({
      id: "workflow:" + item.id, name: item.title || item.id, description: item.summary || "",
      category: "automation", source: "workflow_registry", availability: "saved", risk: "varies", approvalRequired: true
    }));
    return [...capabilities, ...agentItems, ...extensionItems, ...integrationItems, ...mcpItems, ...workflowItems];
  }
  function intentCategories(query) {
    const text = String(query || "").toLowerCase();
    return Object.entries(TERMS).filter(([, terms]) => terms.some(term => text.includes(term))).map(([id]) => id);
  }
  function discover(query = "", limit = 12) {
    const text = String(query || "").trim().slice(0, MAX_QUERY);
    const terms = text.toLowerCase().split(/[^a-z0-9_.-]+/).filter(x => x.length > 1);
    const categories = intentCategories(text);
    const all = snapshot();
    const results = all.map(item => {
      const haystack = [item.id,item.name,item.description,item.category,item.source].join(" ").toLowerCase();
      const lexical = terms.reduce((score, term) => score + (haystack.includes(term) ? (item.id.includes(term) ? 4 : 1) : 0), 0);
      const intent = categories.includes(item.category) ? 3 : 0;
      const matched = lexical + intent > 0;
      const ready = ["registered","installed","connected","available","saved"].includes(item.availability) ? 1 : 0;
      return { ...item, matched, score: lexical + intent + (matched ? ready : 0) };
    }).filter(item => !text || item.matched)
      .sort((a,b) => b.score-a.score || a.name.localeCompare(b.name))
      .slice(0, clamp(limit,1,MAX_RESULTS));
    return Object.freeze({ query: text, matchedCategories: categories, totalRegistered: all.length,
      results: results.map(item => Object.freeze(item)), generatedAt: now() });
  }
  async function availability(id) {
    const key = String(id || "");
    const item = snapshot().find(entry => entry.id === key);
    if (!item) return Object.freeze({ id: key, available: false, status: "not_registered", reason: "No matching capability is registered." });
    if (item.source === "action_engine") {
      const state = await actionEngine.getAvailability(item.id);
      return Object.freeze({ id: item.id, name: item.name, ...state, source: item.source, risk: item.risk, approvalRequired: item.approvalRequired });
    }
    const ready = ["registered","installed","connected","available","saved"].includes(item.availability);
    return Object.freeze({ id: item.id, name: item.name, available: ready, status: item.availability,
      source: item.source, risk: item.risk, approvalRequired: item.approvalRequired,
      reason: ready ? "Registered in AURORA. Its underlying capability still enforces its own permissions." : "Listed but not currently ready to use." });
  }
  function recommend(query, limit = 8) {
    const result = discover(query, limit);
    const ready = result.results.filter(item => ["registered","installed","connected","available","saved"].includes(item.availability));
    return Object.freeze({ query: result.query, recommendations: ready,
      unavailable: result.results.filter(item => !ready.includes(item)),
      matchedCategories: result.matchedCategories,
      executionPolicy: "Read-only discovery. Execution must pass through the Action Engine, consent checks and approval broker.",
      generatedAt: result.generatedAt });
  }
  async function inspect() {
    const items = snapshot();
    const states = await Promise.all(items.filter(x => x.source === "action_engine").map(async item => {
      try { return [item.id, await actionEngine.getAvailability(item.id)]; }
      catch { return [item.id, { available: false, status: "availability_check_failed" }]; }
    }));
    const byId = new Map(states);
    const count = source => items.filter(x => x.source === source).length;
    return Object.freeze({ total: items.length, actionCapabilities: count("action_engine"), agents: count("agent_registry"),
      extensions: count("extension_registry"), integrations: count("integration_registry"),
      mcpServers: count("mcp_registry"), workflows: count("workflow_registry"),
      items: items.map(item => Object.freeze({ ...item, liveAvailability: item.source === "action_engine" ? (byId.get(item.id) || { available: false, status: "unknown" }) : null })) });
  }
  return Object.freeze({ discover, recommend, availability, inspect, categories: () => Object.keys(TERMS) });
}
export { createAuroraCapabilityOrchestrator };
