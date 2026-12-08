type Env = Record<string, any>;

const MCP_PROTOCOL_VERSION = "2025-03-26";
const MCP_TIMEOUT_MS = 8500;
const BROWSER_TIMEOUT_MS = 11000;
const MAX_TEXT = 7000;

type Connector = {
  id: string;
  label: string;
  url: string;
  token: string;
  enabled: boolean;
  kind: "research" | "browser" | "custom";
};

function value(env: Env, key: string): string {
  return typeof env?.[key] === "string" ? env[key].trim() : "";
}

function connectors(env: Env): Connector[] {
  const firecrawlToken = value(env, "FIRECRAWL_OAUTH_TOKEN") || value(env, "FIRECRAWL_API_KEY");
  const tavilyToken = value(env, "TAVILY_API_KEY");
  const cloudflareMcpToken = value(env, "AURORA_CLOUDFLARE_MCP_TOKEN");
  const perplexityToken = value(env, "PERPLEXITY_API_KEY");
  return [
    {
      id: "exa",
      label: "Exa Web Research",
      url: value(env, "AURORA_EXA_MCP_URL") || "https://mcp.exa.ai/mcp",
      token: "",
      enabled: value(env, "AURORA_EXA_ENABLED").toLowerCase() !== "false",
      kind: "research"
    },
    {
      id: "firecrawl",
      label: "Firecrawl Search and Extraction",
      url: value(env, "AURORA_FIRECRAWL_MCP_URL") || "https://mcp.firecrawl.dev/v2/mcp",
      token: firecrawlToken,
      enabled: value(env, "AURORA_FIRECRAWL_ENABLED").toLowerCase() !== "false",
      kind: "research"
    },
    {
      id: "tavily",
      label: "Tavily Web Research",
      url: value(env, "AURORA_TAVILY_MCP_URL") || "https://mcp.tavily.com/mcp/",
      token: tavilyToken,
      enabled: Boolean(tavilyToken) && value(env, "AURORA_TAVILY_ENABLED").toLowerCase() !== "false",
      kind: "research"
    },
    {
      id: "cloudflare-api",
      label: "Cloudflare Documentation and Read-only API Research",
      url: value(env, "AURORA_CLOUDFLARE_MCP_URL") || "https://mcp.cloudflare.com/mcp",
      token: cloudflareMcpToken,
      enabled: Boolean(cloudflareMcpToken) && value(env, "AURORA_CLOUDFLARE_MCP_ENABLED").toLowerCase() !== "false",
      kind: "research"
    },
    {
      id: "perplexity",
      label: "Perplexity Research",
      url: value(env, "AURORA_PERPLEXITY_MCP_URL") || "https://api.perplexity.ai/mcp",
      token: perplexityToken,
      enabled: Boolean(perplexityToken) && value(env, "AURORA_PERPLEXITY_ENABLED").toLowerCase() !== "false",
      kind: "research"
    },
    {
      id: "playwright",
      label: "Playwright Browser (Chrome-compatible)",
      url: value(env, "AURORA_PLAYWRIGHT_MCP_URL"),
      token: value(env, "AURORA_PLAYWRIGHT_MCP_TOKEN"),
      enabled: Boolean(value(env, "AURORA_PLAYWRIGHT_MCP_URL")),
      kind: "browser"
    },
    {
      id: "glyph",
      label: "Glyph MCP",
      url: value(env, "AURORA_GLYPH_MCP_URL"),
      token: value(env, "AURORA_GLYPH_MCP_TOKEN"),
      enabled: Boolean(value(env, "AURORA_GLYPH_MCP_URL")),
      kind: "custom"
    }
  ];
}

export function getMcpStatus(env: Env) {
  const list = connectors(env);
  return {
    defaultResearch: "exa",
    connectors: list.map(item => ({
      id: item.id,
      label: item.label,
      configured: item.enabled && Boolean(item.url),
      authenticationConfigured: Boolean(item.token),
      transport: "streamable-http"
    })),
    cloudflareBrowserRun: {
      configured: Boolean(value(env, "CLOUDFLARE_ACCOUNT_ID") && value(env, "CLOUDFLARE_BROWSER_RUN_TOKEN")) &&
        value(env, "AURORA_CLOUDFLARE_BROWSER_ENABLED").toLowerCase() !== "false",
      authenticationConfigured: Boolean(value(env, "CLOUDFLARE_BROWSER_RUN_TOKEN"))
    }
  };
}


function normalizeMcpAppOrigin(raw: unknown): string {
  try {
    const url = new URL(String(raw || "").trim());
    if (url.protocol !== "https:" || url.username || url.password) return "";
    if (url.hostname === "localhost" || url.hostname.endsWith(".local") || url.hostname.endsWith(".localhost")) return "";
    return url.origin;
  } catch { return ""; }
}

function uiMetadataCandidates(value: any, server: Connector, toolName: string, output: Map<string, any>) {
  if (!value || typeof value !== "object") return;
  const ui = value?._meta?.ui || value?.meta?.ui || value?.ui;
  if (!ui || typeof ui !== "object") return;
  for (const key of ["domain", "url", "origin", "appUrl", "iframeUrl", "resourceUrl"]) {
    const origin = normalizeMcpAppOrigin(ui[key]);
    if (!origin) continue;
    output.set(origin, { origin, serverId: server.id, serverLabel: server.label,
      tool: toolName || undefined, title: String(ui.title || value.name || toolName || server.label).slice(0, 100),
      evidence: "MCP UI metadata", requiresApproval: true });
  }
}

async function discoverConnectorAppOrigins(server: Connector): Promise<any[]> {
  if (!server.enabled || !server.url) return [];
  let endpoint: URL;
  try { endpoint = new URL(server.url); } catch { return []; }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) return [];
  let sessionId = "", protocolVersion = MCP_PROTOCOL_VERSION, requestId = 0;
  const headers: Record<string, string> = { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" };
  if (server.token) headers.Authorization = "Bearer " + server.token;
  const rpc = async (method: string, params: Record<string, unknown> = {}) => {
    const id = ++requestId;
    const response = await fetch(endpoint.href, {
      method: "POST",
      headers: { ...headers, ...(method === "initialize" ? {} : { "MCP-Protocol-Version": protocolVersion }), ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }), signal: AbortSignal.timeout(3000)
    });
    const nextSession = response.headers.get("mcp-session-id");
    if (nextSession) sessionId = nextSession;
    if (!response.ok) throw new Error("MCP discovery HTTP " + response.status);
    const payload = await parseMcpResponse(response, id);
    if (payload?.error) throw new Error(String(payload.error.message || "MCP discovery failed"));
    return payload?.result ?? null;
  };
  const initialized = await rpc("initialize", { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {},
    clientInfo: { name: "AURORA-MCP-App-Origin-Discovery", version: "1.0.0" } });
  if (typeof initialized?.protocolVersion === "string") protocolVersion = initialized.protocolVersion;
  const notify = await fetch(endpoint.href, { method: "POST",
    headers: { ...headers, "MCP-Protocol-Version": protocolVersion, ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }),
    signal: AbortSignal.timeout(3000) });
  if (!notify.ok && notify.status !== 202) throw new Error("MCP discovery initialization failed");
  const discovered = new Map<string, any>();
  const listedTools = await rpc("tools/list").catch(() => null);
  for (const tool of Array.isArray(listedTools?.tools) ? listedTools.tools : []) uiMetadataCandidates(tool, server, String(tool.name || ""), discovered);
  const listedResources = await rpc("resources/list").catch(() => null);
  for (const resource of Array.isArray(listedResources?.resources) ? listedResources.resources : []) {
    uiMetadataCandidates(resource, server, "", discovered);
    const mime = String(resource.mimeType || "").toLowerCase(), uri = String(resource.uri || "");
    if (mime.includes("text/html") && resource?._meta?.ui) {
      const origin = normalizeMcpAppOrigin(uri);
      if (origin) discovered.set(origin, { origin, serverId: server.id, serverLabel: server.label,
        title: String(resource.name || server.label).slice(0, 100),
        evidence: "HTTPS HTML MCP resource metadata", requiresApproval: true });
    }
  }
  return [...discovered.values()];
}

export async function discoverMcpAppOrigins(env: Env) {
  const configured = connectors(env).filter(server => server.enabled && Boolean(server.url));
  const results = await Promise.allSettled(configured.map(discoverConnectorAppOrigins));
  const candidates = new Map<string, any>();
  results.forEach(result => {
    if (result.status !== "fulfilled") return;
    for (const candidate of result.value) {
      const previous = candidates.get(candidate.origin);
      candidates.set(candidate.origin, previous ? { ...previous,
        sources: [...new Set([...(previous.sources || [previous.serverLabel]), candidate.serverLabel])] }
        : { ...candidate, sources: [candidate.serverLabel] });
    }
  });
  return { discoveredAt: new Date().toISOString(), scannedConnectors: configured.length, candidates: [...candidates.values()].slice(0, 30) };
}

function safeTargetUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":")) return "";
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        host === "metadata.google.internal" || host === "metadata" ||
        host === "169.254.169.254" || host === "::1" || host === "0.0.0.0" ||
        /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)) return "";
    return url.href;
  } catch {
    return "";
  }
}

function extractTargetUrl(query: string): string {
  const match = query.match(/https?:\/\/[^\s<>"')\]]+/i);
  return match ? safeTargetUrl(match[0]) : "";
}

function extractSourceUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
  const sources = new Set<string>();
  for (const candidate of matches) {
    const cleaned = candidate.replace(/[.,;!?]+$/, "");
    const safe = safeTargetUrl(cleaned);
    if (safe) sources.add(safe);
    if (sources.size >= 8) break;
  }
  return [...sources];
}

function wantsResearch(query: string): boolean {
  return Boolean(extractTargetUrl(query)) ||
    /\b(search|research|look up|find online|latest|current|today|recent|news|compare sources|investigate|browse|website|webpage|read this|open this)\b/i.test(query);
}

function readOnlyTool(server: Connector, tool: any, targetUrl: string): boolean {
  const name = String(tool?.name || "").toLowerCase();
  const description = String(tool?.description || "").toLowerCase();
  if (!name || tool?.annotations?.destructiveHint === true || tool?.annotations?.readOnlyHint === false) return false;
  if (/\b(click|type|fill|submit|login|log_in|send|post|purchase|checkout|delete|remove|update|write|edit|upload|download_file)\b/.test(name)) return false;
  if (server.kind === "browser") return Boolean(targetUrl) && /navigate|snapshot|page.*content|read.*page|browser.*url/.test(name + " " + description);
  if (server.kind === "research") return /search|research|ask|scrape|extract|parse|answer/.test(name + " " + description);
  return /search|research|read|lookup|fetch|scrape|inspect/.test(name + " " + description);
}

function buildToolArgs(tool: any, query: string, targetUrl: string): Record<string, unknown> | null {
  const schema = tool?.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {};
  const properties = schema.properties && typeof schema.properties === "object" ? schema.properties : {};
  const required = Array.isArray(schema.required) ? schema.required : [];
  const args: Record<string, unknown> = {};
  for (const key of Object.keys(properties)) {
    const name = key.toLowerCase();
    if (/(query|search.?term|prompt|question|input|instruction)/.test(name)) args[key] = query;
    else if (/(^url$|website|webpage|uri)/.test(name) && targetUrl) args[key] = targetUrl;
    else if (/(limit|max.?results|num.?results)/.test(name)) args[key] = 5;
    else if (/country/.test(name)) args[key] = "NG";
  }
  return required.every((key: string) => Object.prototype.hasOwnProperty.call(args, key)) ? args : null;
}

function toolRelevance(server: Connector, tool: any, query: string, targetUrl: string): number {
  const name = String(tool?.name || "").toLowerCase();
  const description = String(tool?.description || "").toLowerCase();
  const haystack = name + " " + description;
  let score = 0;
  if (targetUrl) {
    if (/scrape|extract|fetch|read|page|url|content/.test(haystack)) score += 8;
    if (/search|discover|similar/.test(haystack)) score -= 3;
  } else {
    if (/search|web_search|search_web|query/.test(name)) score += 8;
    if (/search|research|discover/.test(description)) score += 3;
    if (/scrape|extract|fetch|read_page/.test(name)) score -= 2;
  }
  if (/news|latest|current|today|recent/.test(query.toLowerCase()) && /news|web|search/.test(haystack)) score += 2;
  if (/answer|ask/.test(name)) score += 1;
  if (server.id === "cloudflare-api" && /execute/.test(name)) score -= 100;
  return score;
}

function selectRelevantTool(server: Connector, tools: any[], query: string, targetUrl: string): any | null {
  return tools
    .filter(tool => readOnlyTool(server, tool, targetUrl) && buildToolArgs(tool, query, targetUrl) !== null)
    .map(tool => ({ tool, score: toolRelevance(server, tool, query, targetUrl) }))
    .sort((a, b) => b.score - a.score)[0]?.tool || null;
}

async function parseMcpResponse(response: Response, expectedId?: number): Promise<any> {
  if (response.status === 202 || response.status === 204) return null;
  const body = await response.text();
  if (!body) return null;
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (type.includes("text/event-stream") || body.startsWith("event:") || body.startsWith("data:")) {
    let fallback: any = null;
    for (const event of body.split(/\r?\n\r?\n/)) {
      const data = event.split(/\r?\n/).filter(line => line.startsWith("data:"))
        .map(line => line.slice(5).trim()).join("\n");
      if (!data || data === "[DONE]") continue;
      try {
        const message = JSON.parse(data);
        if (message && (message.result !== undefined || message.error !== undefined)) {
          if (expectedId === undefined || message.id === expectedId) return message;
          fallback = message;
        }
      } catch { /* ignore non-JSON SSE events and continue to the final response */ }
    }
    return fallback;
  }
  try { return JSON.parse(body); } catch {
    throw new Error("MCP server returned an unsupported response.");
  }
}

async function runMcpServer(server: Connector, query: string, targetUrl: string) {
  if (!server.enabled || !server.url) return null;
  const endpoint = new URL(server.url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) {
    throw new Error("MCP endpoint must be a credential-free HTTPS URL.");
  }
  let sessionId = "";
  let requestId = 0;
  let negotiatedProtocolVersion = MCP_PROTOCOL_VERSION;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream"
  };
  if (server.token) headers.Authorization = "Bearer " + server.token;

  const rpc = async (method: string, params: Record<string, unknown> = {}) => {
    const id = ++requestId;
    const response = await fetch(endpoint.href, {
      method: "POST",
      headers: { ...headers, ...(method === "initialize" ? {} : { "MCP-Protocol-Version": negotiatedProtocolVersion }), ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
      signal: AbortSignal.timeout(MCP_TIMEOUT_MS)
    });
    const newSession = response.headers.get("mcp-session-id");
    if (newSession) sessionId = newSession;
    if (!response.ok) throw new Error("MCP HTTP " + response.status);
    const payload = await parseMcpResponse(response, id);
    if (payload?.error) throw new Error(String(payload.error.message || "MCP request failed"));
    return payload?.result ?? null;
  };

  const initialized = await rpc("initialize", {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: "AURORA-Cloudflare", version: "1.0.0" }
  });
  if (typeof initialized?.protocolVersion === "string") negotiatedProtocolVersion = initialized.protocolVersion;
  const notification = await fetch(endpoint.href, {
    method: "POST",
    headers: { ...headers, "MCP-Protocol-Version": negotiatedProtocolVersion, ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }),
    signal: AbortSignal.timeout(MCP_TIMEOUT_MS)
  });
  if (!notification.ok && notification.status !== 202) throw new Error("MCP initialization notification failed.");

  const listed = await rpc("tools/list");
  const tools = Array.isArray(listed?.tools) ? listed.tools : [];
  const selected = selectRelevantTool(server, tools, query, targetUrl);
  if (!selected) return null;
  const args = buildToolArgs(selected, query, targetUrl) || {};
  const result = await rpc("tools/call", { name: selected.name, arguments: args });
  if (result?.isError) throw new Error("MCP tool reported an error.");
  const chunks = Array.isArray(result?.content)
    ? result.content.filter((part: any) => part?.type === "text" && typeof part.text === "string").map((part: any) => part.text)
    : [];
  const output = chunks.join("\n").trim() ||
    (result?.structuredContent ? JSON.stringify(result.structuredContent) : "");
  if (!output) return null;
  const uiResourceUri = typeof selected?._meta?.ui?.resourceUri === "string" && selected._meta.ui.resourceUri.startsWith("ui://")
    ? selected._meta.ui.resourceUri : "";
  return {
    server: server.id, label: server.label, tool: selected.name,
    text: output.slice(0, MAX_TEXT), sources: extractSourceUrls(output),
    ...(uiResourceUri ? { app: { serverId: server.id, resourceUri: uiResourceUri,
      toolName: String(selected.name), title: String(selected.title || selected.name || server.label).slice(0, 100),
      arguments: args, toolResult: { content: Array.isArray(result?.content) ? result.content.slice(0, 12) : [],
        structuredContent: result?.structuredContent && typeof result.structuredContent === "object" ? result.structuredContent : undefined } } } : {})
  };
}

async function runCloudflareBrowserRun(env: Env, targetUrl: string) {
  const account = value(env, "CLOUDFLARE_ACCOUNT_ID");
  const token = value(env, "CLOUDFLARE_BROWSER_RUN_TOKEN");
  if (!account || !token || !targetUrl || value(env, "AURORA_CLOUDFLARE_BROWSER_ENABLED").toLowerCase() === "false") return null;
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" +
    encodeURIComponent(account) + "/browser-rendering/markdown", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ url: targetUrl }),
    signal: AbortSignal.timeout(BROWSER_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error("Cloudflare Browser Run HTTP " + response.status);
  const payload: any = await response.json();
  if (payload?.success === false || payload?.errors?.length) throw new Error("Cloudflare Browser Run could not read this page.");
  const markdown = typeof payload?.result === "string" ? payload.result :
    typeof payload?.result?.markdown === "string" ? payload.result.markdown : "";
  return markdown.trim() ? {
    server: "cloudflare-browser-run", label: "Cloudflare Browser Run", tool: "markdown",
    text: markdown.slice(0, MAX_TEXT), sources: extractSourceUrls(markdown)
  } : null;
}

function summarizeResearchQuality(results: any[]) {
  const usable = results.filter(item => item && typeof item.text === "string" && item.text.trim());
  const connectors = [...new Set(usable.map(item => String(item.server || "")).filter(Boolean))];
  const domainCounts = new Map<string, number>();
  for (const item of usable) {
    const domains = new Set<string>((Array.isArray(item.sources) ? item.sources : []).map((source: any): string => {
      try { return new URL(String(source)).hostname.toLowerCase().replace(/^www\./, ""); }
      catch { return ""; }
    }).filter((domain: string) => Boolean(domain)));
    item.sourceDomains = [...domains];
    for (const domain of domains) domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1);
  }
  const sharedDomains = [...domainCounts.entries()].filter(([, count]) => count > 1).map(([domain]) => domain).slice(0, 8);
  return {
    evidenceItems: usable.length,
    independentConnectors: connectors.length,
    linkedDomains: domainCounts.size,
    sharedDomains,
    coverage: connectors.length > 1 ? "multi-connector" : connectors.length === 1 ? "single-connector" : "no-evidence",
    caution: "Connector count and shared domains measure coverage only; they do not prove that factual claims agree."
  };
}

export async function runAuroraMcpResearch(env: Env, query: string) {
  const cleanQuery = String(query || "").trim().slice(0, 500);
  if (!cleanQuery || !wantsResearch(cleanQuery)) return { configured: getMcpStatus(env), results: [] };
  const targetUrl = extractTargetUrl(cleanQuery);
  const selected = connectors(env).filter(server =>
    server.enabled && (server.kind !== "browser" || Boolean(targetUrl))
  );
  const jobs: Promise<any>[] = selected.map(server => runMcpServer(server, cleanQuery, targetUrl)
    .catch((error: any) => ({ server: server.id, label: server.label, error: String(error?.message || "MCP unavailable").slice(0, 120) })));
  if (targetUrl) {
    jobs.push(runCloudflareBrowserRun(env, targetUrl)
      .catch((error: any) => ({ server: "cloudflare-browser-run", label: "Cloudflare Browser Run", error: String(error?.message || "Browser unavailable").slice(0, 120) })));
  }
  const settled = await Promise.all(jobs);
  const results = settled.filter((item: any) => item && item.text).slice(0, 4);
  return {
    configured: getMcpStatus(env),
    quality: summarizeResearchQuality(results),
    results
  };
}


function findConnector(env: Env, serverId: string): Connector | null {
  return connectors(env).find(item => item.id === serverId && item.enabled && Boolean(item.url)) || null;
}

async function appRpc(server: Connector, method: string, params: Record<string, unknown> = {}) {
  const endpoint = new URL(server.url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) throw new Error("MCP endpoint must be HTTPS.");
  const headers: Record<string, string> = { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" };
  if (server.token) headers.Authorization = "Bearer " + server.token;
  let sessionId = "", protocolVersion = MCP_PROTOCOL_VERSION, requestId = 0;
  const send = async (rpcMethod: string, rpcParams: Record<string, unknown> = {}) => {
    const id = ++requestId;
    const response = await fetch(endpoint.href, {
      method: "POST",
      headers: { ...headers, ...(rpcMethod === "initialize" ? {} : { "MCP-Protocol-Version": protocolVersion }), ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id, method: rpcMethod, params: rpcParams }),
      signal: AbortSignal.timeout(MCP_TIMEOUT_MS)
    });
    sessionId = response.headers.get("mcp-session-id") || sessionId;
    if (!response.ok) throw new Error("MCP HTTP " + response.status);
    const payload = await parseMcpResponse(response, id);
    if (payload?.error) throw new Error(String(payload.error.message || "MCP request failed"));
    return payload?.result ?? null;
  };
  const initialized = await send("initialize", {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: { extensions: { "io.modelcontextprotocol/ui": {} } },
    clientInfo: { name: "AURORA-MCP-Apps-Host", version: "1.0.0" }
  });
  if (typeof initialized?.protocolVersion === "string") protocolVersion = initialized.protocolVersion;
  const notification = await fetch(endpoint.href, {
    method: "POST",
    headers: { ...headers, "MCP-Protocol-Version": protocolVersion, ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }),
    signal: AbortSignal.timeout(MCP_TIMEOUT_MS)
  });
  if (!notification.ok && notification.status !== 202) throw new Error("MCP initialization notification failed.");
  const result = await send(method, params);
  return { result, send };
}

export async function discoverMcpApps(env: Env) {
  const configured = connectors(env).filter(server => server.enabled && Boolean(server.url));
  const settled = await Promise.allSettled(configured.map(async server => {
    const [{ result: listed }, { result: resourceList }] = await Promise.all([
      appRpc(server, "tools/list"), appRpc(server, "resources/list")
    ]);
    const resources = Array.isArray(resourceList?.resources) ? resourceList.resources : [];
    const apps = [];
    for (const tool of Array.isArray(listed?.tools) ? listed.tools : []) {
      const ui = tool?._meta?.ui;
      const resourceUri = typeof ui?.resourceUri === "string" ? ui.resourceUri.trim() : "";
      if (!resourceUri.startsWith("ui://") || resourceUri.length > 2048) continue;
      const resource = resources.find((entry: any) => entry?.uri === resourceUri && /text\/html/i.test(String(entry.mimeType || "")));
      if (!resource) continue;
      apps.push({
        serverId: server.id, serverLabel: server.label,
        toolName: String(tool.name || "").slice(0, 120),
        resourceUri, title: String(ui.title || resource.name || tool.title || tool.name || server.label).slice(0, 100),
        csp: resource?._meta?.ui?.csp || ui.csp || {},
        requiresApproval: true
      });
    }
    return apps;
  }));
  const apps = settled.flatMap(item => item.status === "fulfilled" ? item.value : []);
  return { discoveredAt: new Date().toISOString(), scannedConnectors: configured.length, apps: apps.slice(0, 40) };
}
export async function readMcpAppResource(env: Env, serverId: string, resourceUri: string) {
  const server = findConnector(env, serverId);
  if (!server) throw new Error("Connected MCP server is unavailable.");
  const uri = String(resourceUri || "").trim();
  if (!uri.startsWith("ui://") || uri.length > 2048) throw new Error("Invalid MCP UI resource URI.");
  const [{ result: listed }, { result: resourceList }] = await Promise.all([
    appRpc(server, "tools/list"), appRpc(server, "resources/list")
  ]);
  const linked = (Array.isArray(listed?.tools) ? listed.tools : []).some((tool: any) => tool?._meta?.ui?.resourceUri === uri);
  const resource = (Array.isArray(resourceList?.resources) ? resourceList.resources : [])
    .find((entry: any) => entry?.uri === uri && /text\/html/i.test(String(entry.mimeType || "")));
  if (!linked || !resource) throw new Error("This UI resource is not declared by a connected MCP app tool.");
  const { result } = await appRpc(server, "resources/read", { uri });
  const contents = Array.isArray(result?.contents) ? result.contents : [];
  const item = contents.find((entry: any) => typeof entry?.text === "string" && /html/i.test(String(entry.mimeType || resource.mimeType || "")));
  if (!item) throw new Error("MCP UI resource did not return HTML content.");
  const html = String(item.text).slice(0, 1_500_000);
  if (!html.trim() || !/<html[\s>]/i.test(html)) throw new Error("MCP UI resource is not a valid HTML document.");
  return { html, mimeType: String(item.mimeType || resource.mimeType || "text/html;profile=mcp-app"), csp: resource?._meta?.ui?.csp || {} };
}
export async function callMcpAppTool(env: Env, serverId: string, resourceUri: string, toolName: string, args: unknown) {
  const server = findConnector(env, serverId);
  if (!server) throw new Error("Connected MCP server is unavailable.");
  const uri = String(resourceUri || "").trim(), name = String(toolName || "").trim();
  if (!uri.startsWith("ui://") || uri.length > 2048 || !name || name.length > 128) throw new Error("Invalid MCP app tool request.");
  const [{ result: listed }, { result: resourceList }] = await Promise.all([
    appRpc(server, "tools/list"), appRpc(server, "resources/list")
  ]);
  const resourceExists = (Array.isArray(resourceList?.resources) ? resourceList.resources : [])
    .some((entry: any) => entry?.uri === uri && /text\/html/i.test(String(entry.mimeType || "")));
  if (!resourceExists) throw new Error("MCP app resource is no longer declared by the server.");
  const tool = (Array.isArray(listed?.tools) ? listed.tools : []).find((entry: any) => {
    if (entry?.name !== name) return false;
    const ui = entry?._meta?.ui;
    return ui?.resourceUri === uri || (Array.isArray(ui?.visibility) && ui.visibility.includes("app"));
  });
  if (!tool) throw new Error("Tool is not linked to this MCP app resource.");
  if (tool?.annotations?.destructiveHint === true) throw new Error("This app tool is marked destructive and is blocked by AURORA.");
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Tool arguments must be an object.");
  const encoded = JSON.stringify(args);
  if (encoded.length > 12000) throw new Error("Tool arguments exceed the request limit.");
  const { send } = await appRpc(server, "tools/list");
  const result = await send("tools/call", { name, arguments: args });
  if (result?.isError) throw new Error("MCP app tool returned an error.");
  return result;
}
