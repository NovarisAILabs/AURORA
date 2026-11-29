import { readStoredJson, isRecord } from "./aurora-storage-guard.js";
/**
 * Declarative extension catalogue. It stores manifests only: no downloaded
 * JavaScript, dynamic imports, eval, or arbitrary code execution.
 * Installation is metadata approval, not automatic capability execution.
 */
const KEY = "aurora-extensions-v1";
const ID = /^[a-z][a-z0-9_.-]{2,64}$/;
function createAuroraExtensionRegistry(options = {}) {
  const storage = options.storage === undefined ? globalThis.localStorage : options.storage;
  const getCapabilities = options.getCapabilities || (() => []);
  const now = options.now || (() => new Date().toISOString());
  const executeCapability = options.executeCapability;
  const appVersion = String(options.appVersion || "0.2.0");
  const platform = String(options.platform || globalThis.Capacitor?.getPlatform?.() || "web");
  function compareVersions(left, right) {
    const a = String(left || "0").split(".").map(x => Number.parseInt(x, 10) || 0);
    const b = String(right || "0").split(".").map(x => Number.parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const delta = (a[i] || 0) - (b[i] || 0);
      if (delta) return Math.sign(delta);
    }
    return 0;
  }
  function read() {
    return readStoredJson(storage, KEY, [], value => Array.isArray(value) && value.length <= 100 && value.every(item =>
      isRecord(item) && ID.test(String(item.id || "")) && typeof item.name === "string" &&
      typeof item.version === "string" && Array.isArray(item.capabilities) &&
      item.capabilities.every(id => typeof id === "string") &&
      Array.isArray(item.permissions || []) && (item.permissions || []).every(id => typeof id === "string") &&
      (item.supportedPlatforms === undefined || (Array.isArray(item.supportedPlatforms) && item.supportedPlatforms.length <= 3 && item.supportedPlatforms.every(x => ["android", "web", "ios"].includes(x)))) &&
      (item.minAppVersion === undefined || typeof item.minAppVersion === "string") &&
      ["installed", "disabled"].includes(item.status) && item.executesCode === false
    ), "AURORA extensions");
  }
  function write(items) {
    if (!storage?.setItem) throw new Error("Extension storage is unavailable.");
    storage.setItem(KEY, JSON.stringify(items.slice(-100)));
  }
  function validate(manifest) {
    if (!manifest || !ID.test(String(manifest.id || ""))) throw new Error("Extension ID is invalid.");
    if (!String(manifest.name || "").trim() || !String(manifest.version || "").trim()) throw new Error("Extension name and version are required.");
    const requested = Array.isArray(manifest.capabilities) ? [...new Set(manifest.capabilities.map(String))] : [];
    const known = new Set(getCapabilities().map(x => x.id));
    const unknown = requested.filter(id => !known.has(id));
    if (unknown.length) throw new Error("Extension requests unknown capabilities: " + unknown.join(", "));
    const supportedPlatforms = Array.isArray(manifest.supportedPlatforms) ? [...new Set(manifest.supportedPlatforms.map(String))] : ["android", "web"];
    if (!supportedPlatforms.length || supportedPlatforms.some(item => !["android", "web", "ios"].includes(item))) throw new Error("Supported platforms must be android, web or ios.");
    const minAppVersion = String(manifest.minAppVersion || "0.0.0");
    if (!/^\d+\.\d+\.\d+$/.test(minAppVersion)) throw new Error("Minimum AURORA version must use major.minor.patch format.");
    return {
      id: manifest.id, name: String(manifest.name).slice(0, 100),
      version: String(manifest.version).slice(0, 40),
      description: String(manifest.description || "").slice(0, 500),
      capabilities: requested,
      permissions: Array.isArray(manifest.permissions) ? [...new Set(manifest.permissions.map(String))].slice(0, 20) : [],
      supportedPlatforms, minAppVersion
    };
  }
  function compatibility(value) {
    const platformSupported = value.supportedPlatforms.includes(platform);
    const versionSupported = compareVersions(appVersion, value.minAppVersion) >= 0;
    return Object.freeze({
      compatible: platformSupported && versionSupported, platform, appVersion,
      platformSupported, versionSupported,
      reason: !platformSupported ? "This extension does not support " + platform + "." :
        !versionSupported ? "Requires AURORA " + value.minAppVersion + " or newer." :
        "Compatible with this AURORA installation."
    });
  }
  function preview(manifest) {
    const value = validate(manifest);
    const report = compatibility(value);
    return Object.freeze({
      ...value, ...report,
      status: report.compatible ? "approval_required" : "incompatible",
      executesCode: false,
      note: "Review compatibility, requested capabilities and permissions before installing this metadata-only extension."
    });
  }
  function install(manifest, decision = {}) {
    const value = validate(manifest);
    const report = compatibility(value);
    if (!report.compatible) throw Object.assign(new Error(report.reason), { code: "INCOMPATIBLE_EXTENSION" });
    if (decision.approved !== true) throw Object.assign(new Error("Explicit approval is required to install this extension."), { code: "APPROVAL_REQUIRED" });
    const items = read().filter(x => x.id !== value.id);
    const record = { ...value, ...report, installedAt: now(), status: "installed", executesCode: false };
    items.push(record);
    write(items);
    return Object.freeze({ ...record });
  }
  async function execute(extensionId, capabilityId, input = {}) {
    const extension = read().find(item => item.id === String(extensionId) && item.status === "installed");
    if (!extension) throw new Error("Installed extension was not found.");
    if (!extension.capabilities.includes(String(capabilityId))) throw new Error("This extension did not request that capability.");
    if (typeof executeCapability !== "function") throw new Error("The AURORA capability executor is unavailable.");
    return executeCapability({ capabilityId: String(capabilityId), input: input && typeof input === "object" ? input : {} });
  }
  function uninstall(id) {
    const items = read(), next = items.filter(x => x.id !== String(id));
    if (next.length === items.length) return false;
    write(next);
    return true;
  }
  function list() {
    return read().map(x => Object.freeze({ ...x, capabilities: [...(x.capabilities || [])], permissions: [...(x.permissions || [])] }));
  }
  return Object.freeze({ preview, compatibility: manifest => compatibility(validate(manifest)), install, execute, uninstall, list, platform, appVersion });
}
export { createAuroraExtensionRegistry };
