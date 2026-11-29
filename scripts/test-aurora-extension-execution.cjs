const assert = require("node:assert/strict");

(async () => {
  const { createAuroraExtensionRegistry } = await import("../src/core/aurora-extension-registry.js");
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const calls = [];
  const registry = createAuroraExtensionRegistry({
    storage, appVersion: "0.2.0", platform: "android",
    getCapabilities: () => [{ id: "device.get_status" }, { id: "device.set_flashlight" }],
    executeCapability: async request => { calls.push(request); return { status: "completed" }; }
  });
  const manifest = { id: "device-tools", name: "Device Tools", version: "1.0.0", capabilities: ["device.get_status"] };
  assert.throws(() => registry.install(manifest), /approval/i);
  const preview = registry.preview(manifest);
  assert.equal(preview.compatible, true);
  assert.equal(preview.platform, "android");
  assert.equal(preview.versionSupported, true);
  assert.throws(() => registry.install({ ...manifest, supportedPlatforms: ["web"] }, { approved: true }), /does not support android/i);
  assert.throws(() => registry.install({ ...manifest, minAppVersion: "0.3.0" }, { approved: true }), /requires aurora 0.3.0/i);
  assert.equal(registry.preview({ ...manifest, minAppVersion: "0.3.0" }).compatible, false);
  registry.install(manifest, { approved: true });
  const result = await registry.execute("device-tools", "device.get_status", {});
  assert.equal(result.status, "completed");
  assert.equal(calls.length, 1);
  await assert.rejects(registry.execute("device-tools", "device.set_flashlight", { enabled: true }), /did not request/i);
  await assert.rejects(registry.execute("missing-extension", "device.get_status", {}), /not found/i);
  assert.equal(registry.list()[0].executesCode, false);
  assert.deepEqual(registry.list()[0].supportedPlatforms, ["android", "web"]);
  assert.equal(registry.list()[0].minAppVersion, "0.0.0");
  assert.equal(registry.list()[0].compatible, true);
  const savedRaw = values.get("aurora-extensions-v1");
  values.set("aurora-extensions-v1", "{corrupt");
  assert.throws(() => registry.list(), /corrupt|invalid structure/i, "Corrupt extension storage must fail closed.");
  assert.equal(values.get("aurora-extensions-v1"), "{corrupt", "Corrupt extension data must never be silently reset.");
  values.set("aurora-extensions-v1", savedRaw);
  values.set("aurora-extensions-v1", JSON.stringify([{ id: "bad", name: "Bad", version: "1", capabilities: [], status: "installed", executesCode: true }]));
  assert.throws(() => registry.list(), /invalid structure/i, "Unsafe or malformed persisted manifests must fail closed.");
  console.log("AURORA extension execution tests passed: compatibility, approval, manifest allowlist, no arbitrary code and Action Engine delegation.");
})().catch(error => { console.error(error); process.exitCode = 1; });
