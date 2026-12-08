export function isAllowedMcpAppUrl(value, allowedOrigins = [], hostOrigin = "") {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && url.origin !== String(hostOrigin || "")
      && Array.isArray(allowedOrigins)
      && allowedOrigins.some(origin => { try { return new URL(String(origin).trim()).origin === url.origin; } catch { return false; } });
  } catch { return false; }
}
