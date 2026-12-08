const KEY = "aurora-mcp-approved-app-origins-v1";
export function normalizeAuroraMcpOrigin(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return "";
    if (url.hostname === "localhost" || url.hostname.endsWith(".local") || url.hostname.endsWith(".localhost")) return "";
    return url.origin;
  } catch { return ""; }
}
export function getApprovedAuroraMcpOrigins(storage = globalThis.localStorage) {
  try {
    const values = JSON.parse(storage?.getItem?.(KEY) || "[]");
    return Array.isArray(values) ? [...new Set(values.map(normalizeAuroraMcpOrigin).filter(Boolean))].slice(0, 40) : [];
  } catch { return []; }
}
export function approveAuroraMcpOrigin(value, storage = globalThis.localStorage) {
  const origin = normalizeAuroraMcpOrigin(value);
  if (!origin) throw new Error("Only exact HTTPS origins can be approved.");
  const current = getApprovedAuroraMcpOrigins(storage);
  if (!current.includes(origin)) current.push(origin);
  storage?.setItem?.(KEY, JSON.stringify(current.slice(-40)));
  globalThis.dispatchEvent?.(new Event("aurora-mcp-origins-updated"));
  return current;
}
export function revokeAuroraMcpOrigin(value, storage = globalThis.localStorage) {
  const origin = normalizeAuroraMcpOrigin(value);
  const next = getApprovedAuroraMcpOrigins(storage).filter(item => item !== origin);
  storage?.setItem?.(KEY, JSON.stringify(next));
  globalThis.dispatchEvent?.(new Event("aurora-mcp-origins-updated"));
  return next;
}
