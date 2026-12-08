/**
 * Supabase-backed AURORA workspace snapshots.
 * User workspaces are scoped by auth.uid(); admin workspaces additionally
 * require the trusted app_metadata aurora_role=admin claim through RLS.
 * This adapter never accepts a user ID and never stores credentials.
 */
const KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const MAX_SNAPSHOT_BYTES = 1_500_000;
function createAuroraSupabaseWorkspaceAdapter(options = {}) {
  const base = String(options.url || "").trim().replace(/\/$/, "").replace(/\/(?:rest\/v1|auth\/v1)$/i, "");
  const anon = String(options.anonKey || "").trim();
  const getToken = options.getAccessToken;
  const fetcher = options.fetchImpl || globalThis.fetch;
  const configured = Boolean(base && anon && typeof getToken === "function" && typeof fetcher === "function");
  async function request(table, path, init = {}) {
    if (!configured) throw new Error("AURORA workspace cloud storage is not configured.");
    const token = await getToken();
    if (typeof token !== "string" || !token.trim()) throw new Error("Sign in before accessing a cloud workspace.");
    const response = await fetcher(base + "/rest/v1/" + table + path, {
      ...init,
      headers: { apikey: anon, Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) }
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      if (response.status === 401) throw new Error("Your AURORA session expired. Sign in again.");
      if (response.status === 403) throw new Error(table === "aurora_admin_workspaces" ? "Admin workspace access is restricted to authorised administrators." : "You are not authorised to access this workspace.");
      throw new Error("AURORA workspace cloud request failed (" + response.status + "). " + detail.slice(0, 180));
    }
    if (response.status === 204) return null;
    const body = await response.text();
    return body ? JSON.parse(body) : null;
  }
  function tableFor(kind) {
    if (kind === "user") return "aurora_user_workspaces";
    if (kind === "admin") return "aurora_admin_workspaces";
    throw new Error("Workspace kind must be user or admin.");
  }
  function validateKey(key) {
    const value = String(key || "");
    if (!KEY_PATTERN.test(value)) throw new Error("Workspace key is invalid.");
    return value;
  }
  function validateSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) throw new Error("Workspace snapshot must be an object.");
    if (JSON.stringify(snapshot).length > MAX_SNAPSHOT_BYTES) throw new Error("Workspace snapshot exceeds the cloud size limit.");
    return snapshot;
  }
  async function list(kind = "user") {
    const rows = await request(tableFor(kind), "?select=workspace_key,snapshot,revision,updated_at&order=updated_at.desc", { method: "GET" });
    if (!Array.isArray(rows)) throw new Error("Workspace cloud returned an invalid list.");
    return rows;
  }
  async function get(kind, key) {
    const rows = await request(tableFor(kind), "?workspace_key=eq." + encodeURIComponent(validateKey(key)) + "&select=workspace_key,snapshot,revision,updated_at&limit=1", { method: "GET" });
    if (!Array.isArray(rows)) throw new Error("Workspace cloud returned an invalid record.");
    return rows[0] || null;
  }
  async function save(kind, key, snapshot, expectedRevision) {
    const workspaceKey = validateKey(key), value = validateSnapshot(snapshot);
    const table = tableFor(kind);
    if (expectedRevision !== undefined && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) throw new Error("Expected workspace revision is invalid.");
    const current = await get(kind, workspaceKey);
    if (expectedRevision !== undefined && (current?.revision || 0) !== expectedRevision) {
      const error = new Error("Workspace changed elsewhere. Reload the latest version before saving.");
      error.code = "WORKSPACE_REVISION_CONFLICT";
      throw error;
    }
    const revision = (current?.revision || 0) + 1;
    await request(table, "?on_conflict=user_id,workspace_key", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ workspace_key: workspaceKey, snapshot: value, revision, updated_at: new Date().toISOString() })
    });
    return { saved: true, workspaceKey, revision };
  }
  async function remove(kind, key) {
    const workspaceKey = validateKey(key);
    await request(tableFor(kind), "?workspace_key=eq." + encodeURIComponent(workspaceKey), { method: "DELETE", headers: { Prefer: "return=minimal" } });
    return { removed: true, workspaceKey };
  }
  return Object.freeze({ isConfigured: () => configured, list, get, save, remove });
}
export { createAuroraSupabaseWorkspaceAdapter };
