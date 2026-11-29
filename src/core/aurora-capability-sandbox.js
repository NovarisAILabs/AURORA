/**
 * AURORA capability sandbox.
 *
 * Generated capability definitions are declarative only. This sandbox never
 * evaluates generated code, invokes capability.execute, grants permissions,
 * or performs external side effects. It validates allowlisted capability
 * references and input contracts, then issues an auditable simulation receipt.
 */
const KEY = "aurora-capability-sandbox-v1";
const ID = /^[a-z][a-z0-9_.-]{2,64}$/;
const RISKS = new Set(["low", "medium", "high", "critical"]);
const MAX_DRAFTS = 60;
const MAX_STEPS = 8;
const MAX_TEXT = 700;
const MAX_INPUT_CHARS = 12000;

function safeText(value, limit = MAX_TEXT) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
}
function safeJson(value) {
  const text = JSON.stringify(value ?? {});
  if (text.length > MAX_INPUT_CHARS) throw new Error("Sandbox step input exceeds the size limit.");
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Sandbox step input must be a JSON object.");
  return parsed;
}
function slug(value) {
  return safeText(value, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "capability";
}

function createAuroraCapabilitySandbox({ actionEngine, storage = globalThis.localStorage, events = null, now = () => new Date().toISOString(), createId = null } = {}) {
  if (!actionEngine || typeof actionEngine.listCapabilities !== "function" || typeof actionEngine.getAvailability !== "function" || typeof actionEngine.validateInput !== "function") {
    throw new TypeError("Capability sandbox requires the Action Engine's read-only contract inspection methods.");
  }
  const idFactory = createId || (() => globalThis.crypto?.randomUUID?.() || "sandbox-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8));
  let ownerKey = "guest";
  const currentStorageKey = () => KEY + ":" + ownerKey;
  function read() {
    try {
      const value = JSON.parse(storage?.getItem?.(currentStorageKey()) || "[]");
      if (!Array.isArray(value) || value.length > MAX_DRAFTS) return [];
      return value.filter(item => item && ID.test(String(item.id || "")) && item.status && item.sandboxOnly === true && item.executesCode === false && Array.isArray(item.steps));
    } catch { return []; }
  }
  function write(items) {
    if (!storage?.setItem) throw new Error("Capability sandbox storage is unavailable.");
    storage.setItem(currentStorageKey(), JSON.stringify(items.slice(-MAX_DRAFTS)));
  }
  function emit(type, payload) {
    try { events?.publish?.(type, payload, { source: "capability_sandbox" }); } catch {}
  }
  function setOwner(ownerId) {
    const next = String(ownerId || "guest").trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,128}$/.test(next)) throw new Error("Capability sandbox owner ID is invalid.");
    ownerKey = next;
    return list();
  }
  function list() { return read().slice().reverse().map(item => Object.freeze({ ...item, steps: item.steps.map(step => ({ ...step })) })); }
  function get(id) { const item = read().find(entry => entry.id === String(id)); return item ? Object.freeze({ ...item, steps: item.steps.map(step => ({ ...step })) }) : null; }

  function createDraft(spec = {}) {
    const title = safeText(spec.title, 120);
    const summary = safeText(spec.summary, MAX_TEXT);
    const risk = String(spec.risk || "low");
    if (!title || summary.length < 12) throw new Error("A capability draft needs a title and a clear purpose.");
    if (!RISKS.has(risk)) throw new Error("Capability risk is invalid.");
    if (!Array.isArray(spec.steps) || spec.steps.length > MAX_STEPS) throw new Error("A capability draft may contain up to eight declarative steps.");
    if (spec.sourceCode != null || spec.code != null || spec.execute != null || spec.javascript != null) {
      throw new Error("Executable code is not accepted in generated capability drafts.");
    }
    const known = new Map(actionEngine.listCapabilities().map(item => [item.id, item]));
    const steps = spec.steps.map((step, index) => {
      const capabilityId = String(step?.capabilityId || "");
      if (!ID.test(capabilityId) || !known.has(capabilityId)) throw new Error("Sandbox step " + (index + 1) + " references an unregistered capability.");
      return Object.freeze({
        id: "step-" + (index + 1),
        capabilityId,
        label: safeText(step.label || known.get(capabilityId).label, 100),
        input: safeJson(step.input),
        required: step.required !== false
      });
    });
    const id = String(spec.id || ("cap-" + slug(title) + "-" + String(idFactory()).slice(-8))).toLowerCase();
    if (!ID.test(id)) throw new Error("Capability draft ID is invalid.");
    if (read().some(item => item.id === id)) throw new Error("A capability draft with this ID already exists.");
    const record = {
      id, title, summary, risk, status: "sandbox_draft",
      source: safeText(spec.source || "automatic_gap_analysis", 60),
      gap: safeText(spec.gap || "A required execution capability is not registered.", 300),
      missingIntegrations: Array.isArray(spec.missingIntegrations) ? spec.missingIntegrations.slice(0, 8).map(x => safeText(x, 120)) : [],
      steps, createdAt: now(), updatedAt: now(),
      sandboxOnly: true, executesCode: false, networkAccess: false,
      permissionGrants: [], publishedToProduction: false, lastTest: null
    };
    write([...read(), record]);
    emit("capability.sandbox_draft_created", { draftId: id, risk, stepCount: steps.length });
    return Object.freeze({ ...record, steps: steps.map(step => ({ ...step })) });
  }

  async function runContractTests(id) {
    const items = read(), index = items.findIndex(item => item.id === String(id));
    if (index < 0) throw new Error("Capability sandbox draft was not found.");
    const draft = items[index];
    const checks = [];
    if (draft.steps.length === 0) {
      checks.push({ id: "execution_adapter", passed: false, status: "missing", detail: "No registered execution adapter is available. This draft is a capability-gap blueprint only." });
    }
    for (const step of draft.steps) {
      const known = actionEngine.listCapabilities().find(item => item.id === step.capabilityId);
      if (!known) {
        checks.push({ id: step.id, capabilityId: step.capabilityId, passed: false, status: "missing", detail: "Referenced capability is no longer registered." });
        continue;
      }
      let availability;
      try { availability = await actionEngine.getAvailability(step.capabilityId); }
      catch (error) { availability = { available: false, reason: error?.message || "Availability check failed." }; }
      const validation = await actionEngine.validateInput(step.capabilityId, step.input);
      const passed = availability.available === true && validation.valid === true;
      checks.push({
        id: step.id, capabilityId: step.capabilityId, passed,
        status: !availability.available ? "unavailable" : (!validation.valid ? "needs_input" : "contract_valid"),
        detail: !availability.available ? safeText(availability.reason || "Capability is unavailable.", 240) : (!validation.valid ? safeText(validation.reason || "Step input needs configuration.", 240) : "Registered capability and input contract are valid.")
      });
    }
    const passed = checks.length > 0 && checks.every(item => item.passed);
    const report = Object.freeze({
      id: "verification-" + String(idFactory()).slice(-12),
      draftId: draft.id, passed, status: passed ? "passed" : "blocked",
      checks, executed: false, sideEffects: false, permissionsGranted: false,
      networkAccess: false, generatedCodeEvaluated: false,
      verifiedAt: now(),
      note: "Contract-only simulation. No capability adapter was executed and no external change was made."
    });
    const updated = { ...draft, status: passed ? "sandbox_verified" : "sandbox_needs_work", updatedAt: now(), lastTest: report };
    items[index] = updated; write(items);
    emit("capability.sandbox_tested", { draftId: draft.id, passed, checkCount: checks.length });
    return report;
  }

  function publishToSandbox(id, { approved = false } = {}) {
    if (approved !== true) throw Object.assign(new Error("Explicit approval is required to publish a capability to the sandbox catalogue."), { code: "APPROVAL_REQUIRED" });
    const items = read(), index = items.findIndex(item => item.id === String(id));
    if (index < 0) throw new Error("Capability sandbox draft was not found.");
    const draft = items[index];
    if (draft.status !== "sandbox_verified" || draft.lastTest?.passed !== true) throw new Error("Only a passing sandbox-verified draft can be published to the sandbox catalogue.");
    const updated = { ...draft, status: "sandbox_published", updatedAt: now(), publishedToProduction: false };
    items[index] = updated; write(items);
    emit("capability.sandbox_published", { draftId: draft.id, production: false });
    return Object.freeze({ id: updated.id, title: updated.title, status: updated.status, sandboxOnly: true, publishedToProduction: false });
  }

  return Object.freeze({ list, get, setOwner, createDraft, runContractTests, publishToSandbox });
}

export { createAuroraCapabilitySandbox };
