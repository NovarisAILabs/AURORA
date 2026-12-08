/**
 * Explicit, backup-first bridge between the local project workspace and cloud.
 * No background upload or automatic overwrite is performed.
 */
function createAuroraWorkspaceCloudBridge({ store, adapter, getIdentity } = {}) {
  if (!store || !adapter || typeof getIdentity !== "function") throw new Error("Workspace store, cloud adapter and verified identity resolver are required.");
  const issuedBackups = new WeakMap();
  function snapshotFingerprint(snapshot) { return JSON.stringify(snapshot); }
  async function identity() {
    const value = await getIdentity();
    if (!value || typeof value.id !== "string" || !value.id) throw new Error("Sign in to your AURORA account before using cloud workspaces.");
    return value;
  }
  async function status() {
    try {
      const user = await identity();
      return { configured: adapter.isConfigured(), signedIn: true, accountId: user.id, isAdmin: user.app_metadata?.aurora_role === "admin", automaticSync: false };
    } catch {
      return { configured: adapter.isConfigured(), signedIn: false, accountId: null, isAdmin: false, automaticSync: false };
    }
  }
  function createBackup() {
    const snapshot = store.getState();
    const backup = Object.freeze({ kind: "user", key: "main", snapshot, fingerprint: snapshotFingerprint(snapshot), createdAt: new Date().toISOString() });
    issuedBackups.set(backup, backup.fingerprint);
    return backup;
  }
  async function pushBackup(backup, { confirmUpload = false } = {}) {
    if (confirmUpload !== true) throw new Error("Confirm the cloud upload after reviewing and keeping this backup.");
    if (!backup || backup.kind !== "user" || backup.key !== "main" || !backup.snapshot || typeof backup.fingerprint !== "string" || issuedBackups.get(backup) !== backup.fingerprint) throw new Error("A valid local workspace backup created in this session is required.");
    await identity();
    const current = store.getState();
    if (snapshotFingerprint(current) !== backup.fingerprint || snapshotFingerprint(backup.snapshot) !== backup.fingerprint) {
      const error = new Error("The local workspace changed after this backup. Create a fresh backup before uploading.");
      error.code = "WORKSPACE_BACKUP_STALE";
      throw error;
    }
    return adapter.save("user", backup.key, backup.snapshot);
  }
  async function getRemote({ kind = "user", key = "main" } = {}) {
    const user = await identity();
    if (kind === "admin" && user.app_metadata?.aurora_role !== "admin") {
      throw new Error("Admin workspace access requires a trusted administrator role.");
    }
    if (kind !== "user" && kind !== "admin") throw new Error("Workspace kind must be user or admin.");
    return adapter.get(kind, key);
  }
  return Object.freeze({ status, createBackup, pushBackup, getRemote });
}
export { createAuroraWorkspaceCloudBridge };
