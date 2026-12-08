import assert from "node:assert/strict";
import { createAuroraWorkspaceCloudBridge } from "../src/core/aurora-workspace-cloud-bridge.js";
let state = { version: 1, projects: [{ id: "p1" }] };
const writes = [];
const store = { getState: () => JSON.parse(JSON.stringify(state)) };
const adapter = {
  isConfigured: () => true,
  save: async (...args) => { writes.push(args); return { saved: true, revision: 1 }; },
  get: async (...args) => ({ kind: args[0], workspace_key: args[1], snapshot: state })
};
let identity = { id: "user-1", app_metadata: {} };
const bridge = createAuroraWorkspaceCloudBridge({ store, adapter, getIdentity: async () => identity });
assert.deepEqual(await bridge.status(), { configured: true, signedIn: true, accountId: "user-1", isAdmin: false, automaticSync: false });
const forged = { kind: "user", key: "main", snapshot: state, fingerprint: JSON.stringify(state) };
await assert.rejects(bridge.pushBackup(forged, { confirmUpload: true }), /created in this session/);
const backup = bridge.createBackup();
await assert.rejects(bridge.pushBackup(backup), /Confirm the cloud upload/);
state.projects.push({ id: "p2" });
await assert.rejects(bridge.pushBackup(backup, { confirmUpload: true }), error => error.code === "WORKSPACE_BACKUP_STALE");
const fresh = bridge.createBackup();
await bridge.pushBackup(fresh, { confirmUpload: true });
assert.equal(writes.length, 1);
assert.equal(writes[0][0], "user");
await assert.rejects(bridge.getRemote({ kind: "admin" }), /trusted administrator role/);
identity = { id: "admin-1", app_metadata: { aurora_role: "admin" } };
assert.equal((await bridge.getRemote({ kind: "admin", key: "ops" })).kind, "admin");
identity = null;
await assert.rejects(bridge.getRemote(), /Sign in/);
console.log("AURORA backup-first workspace cloud bridge contracts passed.");
