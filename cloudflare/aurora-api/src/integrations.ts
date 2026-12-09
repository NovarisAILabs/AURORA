interface OAuthEnv {
  [key: string]: any;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  AURORA_INTEGRATION_ENCRYPTION_KEY?: string;
  GITHUB_OAUTH_CLIENT_ID?: string;
  GITHUB_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  AURORA_APP_ORIGIN?: string;
  AURORA_ALLOWED_ORIGIN?: string;
}
const encoder = new TextEncoder();
function json(body: unknown, status = 200, headers?: Headers): Response {
  const h = headers || new Headers();
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: h });
}
function cors(request: Request, env: OAuthEnv): Headers {
  const origin = request.headers.get("Origin") || "";
  const configured = String(env.AURORA_ALLOWED_ORIGIN || "").split(",").map(x => x.trim().replace(/\/+$/, "")).filter(Boolean);
  const allowed = new Set(["https://localhost", "http://localhost", "capacitor://localhost", "ionic://localhost", ...configured]);
  const h = new Headers({ "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info", "Access-Control-Max-Age": "86400", "Cache-Control": "no-store" });
  if (origin && (origin === new URL(request.url).origin || allowed.has(origin))) h.set("Access-Control-Allow-Origin", origin);
  return h;
}
function config(env: OAuthEnv) {
  const url = String(env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  return { url, anon: String(env.SUPABASE_ANON_KEY || ""), service: String(env.SUPABASE_SERVICE_ROLE_KEY || "") };
}
function bearer(request: Request) {
  return (request.headers.get("Authorization") || "").match(/^Bearer\s+([^\s]+)$/i)?.[1] || "";
}
async function identity(env: OAuthEnv, token: string): Promise<any | null> {
  const c = config(env);
  if (!c.url || !c.anon || !token) return null;
  const r = await fetch(c.url + "/auth/v1/user", { headers: { apikey: c.anon, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return null;
  const user = await r.json() as any;
  return typeof user?.id === "string" ? user : null;
}
function dbHeaders(env: OAuthEnv, extra: Record<string,string> = {}) {
  const c = config(env);
  return { apikey: c.service, Authorization: "Bearer " + c.service, "Content-Type": "application/json", ...extra };
}
async function db(env: OAuthEnv, path: string, init: RequestInit = {}): Promise<Response> {
  const c = config(env);
  if (!c.url || !c.service) throw new Error("Private integration storage is not configured.");
  return fetch(c.url + "/rest/v1/" + path, { ...init, headers: dbHeaders(env, init.headers as Record<string,string> || {}), signal: AbortSignal.timeout(8000) });
}
function b64url(bytes: Uint8Array) {
  let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function randomToken(size = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(size)); return b64url(bytes);
}
async function sha256(value: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
async function encryptionKey(env: OAuthEnv) {
  const raw = String(env.AURORA_INTEGRATION_ENCRYPTION_KEY || "");
  if (!raw) throw new Error("Integration encryption is not configured.");
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("Integration encryption key must be base64-encoded 32-byte data.");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(env: OAuthEnv, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(env), encoder.encode(value));
  return "v1." + b64url(iv) + "." + b64url(new Uint8Array(cipher));
}
async function decrypt(env: OAuthEnv, value: string) {
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("Stored token format is invalid.");
  const decode = (part: string) => Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - part.length % 4) % 4)), ch => ch.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(parts[1]) }, await encryptionKey(env), decode(parts[2]));
  return new TextDecoder().decode(plain);
}
async function consumeState(env: OAuthEnv, state: string) {
  const hash = await sha256(state);
  const consumed = await db(env, "aurora_oauth_states?select=*&state_hash=eq." + encodeURIComponent(hash) + "&expires_at=gt." + encodeURIComponent(new Date().toISOString()), { method: "DELETE", headers: { Prefer: "return=representation" } });
  if (!consumed.ok) throw new Error("Could not consume the authorization request.");
  const rows = await consumed.json() as any[];
  return rows?.[0] || null;
}
async function start(request: Request, env: OAuthEnv, headers: Headers) {
  if (request.method !== "POST") return json({ error: "Use POST." }, 405, headers);
  const user = await identity(env, bearer(request));
  if (!user) return json({ error: "A valid AURORA sign-in is required." }, 401, headers);
  let body: any = {};
  try { body = await request.json(); } catch {}
  const provider = String(body?.provider || "github");
  const google = provider === "google";
  if (!google && provider !== "github") return json({ error: "Unsupported provider." }, 400, headers);
  const clientId = google ? env.GOOGLE_OAUTH_CLIENT_ID : env.GITHUB_OAUTH_CLIENT_ID;
  const clientSecret = google ? env.GOOGLE_OAUTH_CLIENT_SECRET : env.GITHUB_OAUTH_CLIENT_SECRET;
  const c = config(env);
  if (!c.url || !c.anon || !c.service || !clientId || !clientSecret || !env.AURORA_INTEGRATION_ENCRYPTION_KEY) return json({ error: "This OAuth provider is not configured on the AURORA Worker yet." }, 503, headers);
  const state = randomToken(), verifier = randomToken(48), challenge = await sha256(verifier);
  const callback = new URL("/api/integrations/oauth/callback", request.url).href;
  const inserted = await db(env, "aurora_oauth_states", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
    state_hash: await sha256(state), user_id: user.id, provider, code_verifier: verifier,
    redirect_uri: callback, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
  }) });
  if (!inserted.ok) return json({ error: "Could not prepare a secure authorization." }, 502, headers);
  const authorize = new URL(google ? "https://accounts.google.com/o/oauth2/v2/auth" : "https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", String(clientId));
  authorize.searchParams.set("redirect_uri", callback);
  authorize.searchParams.set("scope", (google ? ["openid", "email", "profile", "https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/calendar.readonly"] : ["read:user", "user:email"]).join(" "));
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "S256");
  if (google) { authorize.searchParams.set("response_type", "code"); authorize.searchParams.set("access_type", "offline"); authorize.searchParams.set("prompt", "consent"); authorize.searchParams.set("include_granted_scopes", "true"); }
  return json({ authorizeUrl: authorize.href }, 200, headers);
}
async function callback(request: Request, env: OAuthEnv) {
  const url = new URL(request.url), state = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
  const app = String(env.AURORA_APP_ORIGIN || "https://aurora-api.schoolershubit5.workers.dev").replace(/\/$/, "");
  const fail = (provider: string, reason: string) => Response.redirect(app + "/?integration=" + provider + "&status=error&reason=" + encodeURIComponent(reason), 302);
  if (!state || !code) return fail("unknown", "invalid_callback");
  try {
    const row = await consumeState(env, state);
    if (!row || !["github", "google"].includes(row.provider)) return fail("unknown", "invalid_or_expired_state");
    const provider = row.provider, google = provider === "google";
    const clientId = google ? env.GOOGLE_OAUTH_CLIENT_ID : env.GITHUB_OAUTH_CLIENT_ID;
    const clientSecret = google ? env.GOOGLE_OAUTH_CLIENT_SECRET : env.GITHUB_OAUTH_CLIENT_SECRET;
    if (!clientId || !clientSecret) return fail(provider, "provider_not_configured");
    const tokenFields = { client_id: String(clientId), client_secret: String(clientSecret), code, redirect_uri: row.redirect_uri, code_verifier: row.code_verifier, grant_type: "authorization_code" };
    const tokenResponse = await fetch(google ? "https://oauth2.googleapis.com/token" : "https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": google ? "application/x-www-form-urlencoded" : "application/json" },
      body: google ? new URLSearchParams(tokenFields).toString() : JSON.stringify(tokenFields),
      signal: AbortSignal.timeout(10000)
    });
    const token = await tokenResponse.json() as any;
    if (!tokenResponse.ok || !token.access_token) return fail(provider, "token_exchange_failed");
    const profileResponse = await fetch(google ? "https://www.googleapis.com/oauth2/v2/userinfo" : "https://api.github.com/user", {
      headers: { Authorization: "Bearer " + token.access_token, Accept: "application/json", "User-Agent": "AURORA" }, signal: AbortSignal.timeout(8000)
    });
    const profile = await profileResponse.json() as any;
    if (!profileResponse.ok || !profile.id) return fail(provider, "account_verification_failed");
    const accountLabel = google ? (profile.email || profile.name || "") : (profile.login || "");
    const scopeList = google ? String(token.scope || "").split(" ").filter(Boolean) : String(token.scope || "").split(",").filter(Boolean);
    const saved = await db(env, "aurora_provider_connections", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({
      user_id: row.user_id, provider, account_id: String(profile.id), account_label: String(accountLabel).slice(0, 100),
      scopes: scopeList, encrypted_access_token: await encrypt(env, token.access_token),
      encrypted_refresh_token: token.refresh_token ? await encrypt(env, token.refresh_token) : null,
      token_expires_at: token.expires_in ? new Date(Date.now() + Number(token.expires_in) * 1000).toISOString() : null,
      updated_at: new Date().toISOString()
    }) });
    if (!saved.ok) return fail(provider, "secure_storage_failed");
    return Response.redirect(app + "/?integration=" + provider + "&status=connected", 302);
  } catch { return fail("unknown", "authorization_failed"); }
}
async function googleAccessToken(env: OAuthEnv, userId: string, requiredScope: string) {
  const query = "aurora_provider_connections?select=account_label,scopes,encrypted_access_token,encrypted_refresh_token,token_expires_at&user_id=eq." + encodeURIComponent(userId) + "&provider=eq.google";
  const selected = await db(env, query);
  if (!selected.ok) throw new Error("Could not load the signed-in user's Google connection.");
  const rows = await selected.json() as any[];
  const row = rows?.[0];
  if (!row) throw new Error("Connect a Google account before using this feature.");
  const scopes = Array.isArray(row.scopes) ? row.scopes : [];
  if (!scopes.includes(requiredScope)) throw new Error("The connected Google account has not granted the required permission.");
  let accessToken = await decrypt(env, String(row.encrypted_access_token || ""));
  const expiresAt = row.token_expires_at ? Date.parse(row.token_expires_at) : 0;
  if (expiresAt && expiresAt < Date.now() + 60000) {
    if (!row.encrypted_refresh_token) throw new Error("Google authorization expired. Reconnect the account.");
    const refreshToken = await decrypt(env, String(row.encrypted_refresh_token));
    const refreshed = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ client_id: String(env.GOOGLE_OAUTH_CLIENT_ID || ""), client_secret: String(env.GOOGLE_OAUTH_CLIENT_SECRET || ""), refresh_token: refreshToken, grant_type: "refresh_token" }).toString(),
      signal: AbortSignal.timeout(10000)
    });
    const data = await refreshed.json() as any;
    if (!refreshed.ok || !data.access_token) throw new Error("Google token refresh failed. Reconnect the account.");
    accessToken = String(data.access_token);
    const updated = await db(env, "aurora_provider_connections?user_id=eq." + encodeURIComponent(userId) + "&provider=eq.google", {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ encrypted_access_token: await encrypt(env, accessToken), token_expires_at: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString() : null, updated_at: new Date().toISOString() })
    });
    if (!updated.ok) throw new Error("Could not safely update refreshed Google credentials.");
  }
  return { accessToken, accountLabel: String(row.account_label || "") };
}
async function googleWorkspaceAction(request: Request, env: OAuthEnv, headers: Headers, user: any) {
  const url = new URL(request.url);
  if (request.method !== "GET") return json({ error: "Google Workspace actions are read-only and use GET." }, 405, headers);
  try {
    if (url.pathname === "/api/integrations/google/drive/files") {
      const search = String(url.searchParams.get("q") || "").trim().slice(0, 120);
      const pageSize = Math.max(1, Math.min(50, Number(url.searchParams.get("pageSize") || 20) || 20));
      const token = await googleAccessToken(env, user.id, "https://www.googleapis.com/auth/drive.file");
      const params = new URLSearchParams({ pageSize: String(pageSize), orderBy: "modifiedTime desc", fields: "nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink,size)", q: "trashed = false" });
      if (search) params.set("q", "trashed = false and name contains '" + search.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'");
      const pageToken = url.searchParams.get("pageToken");
      if (pageToken && pageToken.length <= 2048) params.set("pageToken", pageToken);
      const response = await fetch("https://www.googleapis.com/drive/v3/files?" + params.toString(), { headers: { Authorization: "Bearer " + token.accessToken }, signal: AbortSignal.timeout(10000) });
      const data = await response.json() as any;
      if (!response.ok) return json({ error: "Google Drive could not complete the file search.", providerStatus: response.status }, 502, headers);
      return json({ provider: "google_drive", accountLabel: token.accountLabel, files: Array.isArray(data.files) ? data.files : [], nextPageToken: data.nextPageToken || null }, 200, headers);
    }
    if (url.pathname === "/api/integrations/google/calendar/events") {
      const token = await googleAccessToken(env, user.id, "https://www.googleapis.com/auth/calendar.readonly");
      const timeMin = url.searchParams.get("timeMin") || new Date().toISOString();
      const timeMax = url.searchParams.get("timeMax") || "";
      if (!Number.isFinite(Date.parse(timeMin)) || (timeMax && (!Number.isFinite(Date.parse(timeMax)) || Date.parse(timeMax) <= Date.parse(timeMin)))) return json({ error: "Provide valid timeMin and timeMax values." }, 400, headers);
      const params = new URLSearchParams({ timeMin: new Date(timeMin).toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: String(Math.max(1, Math.min(100, Number(url.searchParams.get("maxResults") || 25) || 25))), fields: "items(id,summary,description,start,end,location,htmlLink,status,organizer),nextPageToken" });
      if (timeMax) params.set("timeMax", new Date(timeMax).toISOString());
      const pageToken = url.searchParams.get("pageToken");
      if (pageToken && pageToken.length <= 2048) params.set("pageToken", pageToken);
      const response = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events?" + params.toString(), { headers: { Authorization: "Bearer " + token.accessToken }, signal: AbortSignal.timeout(10000) });
      const data = await response.json() as any;
      if (!response.ok) return json({ error: "Google Calendar could not load events.", providerStatus: response.status }, 502, headers);
      return json({ provider: "google_calendar", accountLabel: token.accountLabel, events: Array.isArray(data.items) ? data.items : [], nextPageToken: data.nextPageToken || null }, 200, headers);
    }
  } catch (error: any) {
    return json({ error: String(error?.message || "Google Workspace request failed.") }, 400, headers);
  }
  return json({ error: "Unknown Google Workspace action." }, 404, headers);
}
async function connections(request: Request, env: OAuthEnv, headers: Headers) {
  if (!["GET", "DELETE"].includes(request.method)) return json({ error: "Use GET or DELETE." }, 405, headers);
  const user = await identity(env, bearer(request));
  if (!user) return json({ error: "A valid AURORA sign-in is required." }, 401, headers);
  if (request.method === "DELETE") {
    const provider = new URL(request.url).pathname.endsWith("/google") ? "google" : "github";
    const query = "aurora_provider_connections?select=encrypted_access_token,encrypted_refresh_token&user_id=eq." + encodeURIComponent(user.id) + "&provider=eq." + provider;
    const selected = await db(env, query);
    if (!selected.ok) return json({ error: "Could not verify the provider connection." }, 502, headers);
    const rows = await selected.json() as any[];
    if (!rows?.length) return json({ disconnected: true }, 200, headers);
    try {
      const accessToken = await decrypt(env, String(provider === "google" ? (rows[0].encrypted_refresh_token || rows[0].encrypted_access_token) : rows[0].encrypted_access_token || ""));
      const revoke = provider === "google"
        ? await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(accessToken), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(8000) })
        : await fetch("https://api.github.com/applications/" + encodeURIComponent(String(env.GITHUB_OAUTH_CLIENT_ID)) + "/grant", {
            method: "DELETE",
            headers: { Authorization: "Basic " + btoa(String(env.GITHUB_OAUTH_CLIENT_ID) + ":" + String(env.GITHUB_OAUTH_CLIENT_SECRET)), Accept: "application/vnd.github+json", "Content-Type": "application/json", "User-Agent": "AURORA" },
            body: JSON.stringify({ access_token: accessToken }), signal: AbortSignal.timeout(8000)
          });
      if (!revoke.ok && revoke.status !== 404) return json({ error: "Provider did not confirm token revocation; the connection was kept." }, 502, headers);
    } catch {
      return json({ error: "Could not safely revoke the provider authorization; the connection was kept." }, 502, headers);
    }
    const removed = await db(env, "aurora_provider_connections?user_id=eq." + encodeURIComponent(user.id) + "&provider=eq." + provider, { method: "DELETE" });
    return removed.ok ? json({ disconnected: true, revoked: true }, 200, headers) : json({ error: "GitHub authorization was revoked, but AURORA could not clear the saved connection." }, 502, headers);
  }
  const result = await db(env, "aurora_provider_connections?select=provider,account_id,account_label,scopes,connected_at,updated_at&user_id=eq." + encodeURIComponent(user.id));
  if (!result.ok) return json({ error: "Could not load connected accounts." }, 502, headers);
  return json({ connections: await result.json() }, 200, headers);
}
export async function handleIntegrations(request: Request, env: OAuthEnv): Promise<Response> {
  const url = new URL(request.url), headers = cors(request, env);
  if (request.headers.get("Origin") && !headers.has("Access-Control-Allow-Origin")) return json({ error: "Origin not allowed." }, 403, headers);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (url.pathname === "/api/integrations/oauth/callback") return request.method === "GET" ? callback(request, env) : json({ error: "Use GET." }, 405);
  if (url.pathname === "/api/integrations/oauth/start") return start(request, env, headers);
  if (url.pathname === "/api/integrations/google/drive/files" || url.pathname === "/api/integrations/google/calendar/events") {
    const user = await identity(env, bearer(request));
    if (!user) return json({ error: "A valid AURORA sign-in is required." }, 401, headers);
    return googleWorkspaceAction(request, env, headers, user);
  }
  if (url.pathname === "/api/integrations/connections" || url.pathname === "/api/integrations/connections/github" || url.pathname === "/api/integrations/connections/google") return connections(request, env, headers);
  return json({ error: "Unknown integrations route." }, 404, headers);
}
