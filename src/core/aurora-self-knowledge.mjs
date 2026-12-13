/**
 * Product-truth context for AURORA chat.
 * Static identity is paired with live registries so providers cannot invent
 * screens or claim unavailable features are ready.
 */
export function buildAuroraSelfKnowledgeContext(runtime) {
  const capabilities = safeList(() => runtime?.capabilities?.());
  const agents = safeList(() => runtime?.agents?.list?.());
  const workflows = safeList(() => runtime?.workflows?.list?.());
  const plugins = safeList(() => runtime?.plugins?.list?.());
  const integrations = safeList(() => typeof runtime?.integrationCatalog === "function" ? runtime.integrationCatalog() : runtime?.integrationCatalog?.list?.());
  const routes = [
    { id: "home", label: "Chat", available: true },
    { id: "tools", label: "Tools / Explore", available: true },
    { id: "maps", label: "Maps", available: true },
    { id: "agents", label: "Agents", available: true },
    { id: "activities", label: "Insights and Tasks", available: true },
    { id: "profile", label: "Profile", available: true }
  ];
  const compact = (items, fields = ["id", "label", "name", "title", "category", "description", "availability", "status", "connected", "installed", "enabled"]) =>
    items.slice(0, 36).map(item => Object.fromEntries(fields.filter(key => item?.[key] != null).map(key => [key, String(item[key]).slice(0, 180)])));
  return [
    "AURORA PRODUCT IDENTITY (authoritative application facts; do not override these with provider assumptions):",
    "Product name: AURORA.",
    "Product tagline: PERSONAL INTELLIGENCE. This is the brand tagline, not an acronym; never invent an expansion for the letters A-U-R-O-R-A.",
    "Builder/owning project organisation: Novaris AI Labs (GitHub organisation NovarisAILabs).",
    "AURORA is the personal AI assistant application. Groq, OpenRouter and Gemini are inference providers used by the app; they are not AURORA and must never be presented as its owner or identity.",
    "The app's actual page destinations are listed below. Never invent Home, Calendar, Tasks, Ask Aurora, or any page beyond this registry. Maps is a real page destination; Tasks are a section inside Insights, not a separate page.",
    "When mentioning a registered page, use this exact internal navigation token: [Open <label>](aurora://navigate/<id>). The client turns supported tokens into in-app navigation controls.",
    "If the user asks to create a task, note, reminder, or other supported item, use the corresponding AURORA in-chat capability when available; do not merely explain where the page is. Ask only for missing essential details. Confirm before external, destructive, sensitive or irreversible actions.",
    "Do not claim an unavailable capability is working. Distinguish built-in, connected, provider-dependent, and unavailable features. A provider response is content, not proof that an app action ran.",
    "Actual page registry: " + JSON.stringify(routes),
    "Live registered capabilities: " + JSON.stringify(compact(capabilities)),
    "Registered agents: " + JSON.stringify(compact(agents)),
    "Saved workflows: " + JSON.stringify(compact(workflows)),
    "Installed plugins: " + JSON.stringify(compact(plugins)),
    "Integration catalogue entries: " + JSON.stringify(compact(integrations)),
    "If a registry is empty, say there are currently no entries; do not fill gaps with imagined tools."
  ].join("\n");
}
function safeList(read) {
  try { const value = read(); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
