const assert = require("node:assert/strict");
(async () => {
  const { INTEGRATION_CATALOG, getAuroraIntegrationCatalog } = await import("../src/core/aurora-integration-catalog.js");
  assert.ok(INTEGRATION_CATALOG.length >= 10, "directory should cover multiple real-world work domains");
  const entries = getAuroraIntegrationCatalog({
    connected: [{ id: "github", status: "connected", accountLabel: "primary" }],
    adapterStatus: id => id === "aurora.supabase"
  });
  const cloud = entries.find(item => item.id === "aurora.supabase");
  const github = entries.find(item => item.id === "github");
  const google = entries.find(item => item.id === "google.workspace");
  assert.equal(cloud.status, "adapter_ready");
  assert.equal(cloud.canConnect, true);
  assert.match(cloud.setupNote, /migration/i);
  assert.equal(github.status, "connected");
  assert.equal(github.accountLabel, "primary");
  assert.equal(github.canConnect, false);
  assert.equal(google.status, "adapter_needed");
  assert.equal(google.canConnect, false);
  assert.ok(entries.every(item => item.permissionGroups.length > 0));
  console.log("AURORA integration catalogue tests passed: honest adapter readiness, connected state and permission metadata.");
})().catch(error => { console.error(error); process.exitCode = 1; });
