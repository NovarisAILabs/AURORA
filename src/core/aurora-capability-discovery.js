/**
 * AURORA capability discovery and gap analysis.
 * This module only inspects registered capability metadata and may prepare a
 * declarative sandbox proposal. It cannot grant permissions or run actions.
 */
const STOP = new Set(["please","could","would","should","want","need","help","make","build","create","develop","generate","implement","add","the","and","for","with","from","that","this","into","my","me","you","your","aurora","can","it","something","feature","tool","new"]);
const ACTION_INTENT = /\b(build|create|develop|generate|implement|automate|integrate|connect|execute|edit|export|deploy|publish|manage|track|schedule|monitor|transcribe|analyse|analyze|design|draw|convert|sync|import|send|delete|remove|transfer|pay|purchase|buy|sell|post|share|submit|sign|approve)\b/i;
const HIGH_RISK = /\b(send|delete|remove|transfer|pay|purchase|buy|sell|publish|post|share|submit|sign|approve|unlock|install|run command|terminal|shell|credentials|password|private|medical|health record|bank|financial|money|location|camera|microphone|screen|contact|message|email)\b/i;
const CRITICAL_RISK = /\b(bypass security|disable security|exfiltrate|steal credentials|evade detection|exploit|weapon|malware|ransomware)\b/i;

function words(value) {
  return [...new Set(String(value || "").toLowerCase().match(/[a-z0-9_.-]{3,}/g) || [])].filter(term => !STOP.has(term));
}
function slug(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 38) || "request";
}
function classifyRisk(request) {
  if (CRITICAL_RISK.test(request)) return "critical";
  if (HIGH_RISK.test(request)) return "high";
  if (/\b(account|personal data|student record|customer data|private file|database|admin|security|permission|access control)\b/i.test(request)) return "medium";
  return "low";
}
function missingIntegrationHints(request) {
  const hints = [];
  if (/\b(website|web app|mobile app|game|code|repository|github|build|compile|terminal)\b/i.test(request)) hints.push("A trusted developer workspace and isolated build adapter");
  if (/\b(payment|bank|invoice|checkout|transfer|purchase)\b/i.test(request)) hints.push("A verified payment or finance integration with explicit approval");
  if (/\b(email|sms|whatsapp|message|send)\b/i.test(request)) hints.push("A connected messaging provider and user-confirmed send flow");
  if (/\b(calendar|meeting|schedule|appointment)\b/i.test(request)) hints.push("A connected calendar provider and scoped account consent");
  if (/\b(video|audio|voice|transcribe)\b/i.test(request)) hints.push("A supported media processing provider or device adapter");
  if (/\b(database|cloud sync|sync|storage)\b/i.test(request)) hints.push("A scoped storage connector and account-level access policy");
  if (!hints.length) hints.push("A trusted adapter that implements and verifies the requested operation");
  return [...new Set(hints)].slice(0, 5);
}

function createAuroraCapabilityDiscovery({ actionEngine, sandbox, agents = null, workflows = null, extensions = null, mcpRegistry = null, events = null, now = () => Date.now() } = {}) {
  if (!actionEngine?.listCapabilities || !sandbox?.createDraft) throw new TypeError("Capability discovery requires the Action Engine and capability sandbox.");
  function rank(request) {
    const terms = words(request);
    if (!terms.length) return [];
    return actionEngine.listCapabilities().map(capability => {
      const source = [capability.id, capability.label, capability.category, capability.description].join(" ").toLowerCase();
      const matched = terms.filter(term => source.includes(term));
      const score = matched.reduce((total, term) => total + (capability.id.toLowerCase().includes(term) ? 3 : (capability.label.toLowerCase().includes(term) ? 2 : 1)), 0);
      return { id: capability.id, label: capability.label, category: capability.category, description: capability.description, risk: capability.risk, approvalRequired: capability.approvalRequired, score, matchedTerms: matched };
    }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, 8);
  }
  function inventoryMatches(source, terms, fields) {
    try {
      const values = typeof source?.list === "function" ? source.list() : [];
      if (!Array.isArray(values)) return [];
      return values.map(item => {
        const text = fields.map(key => item?.[key]).filter(value => typeof value === "string").join(" ").toLowerCase();
        const matchedTerms = terms.filter(term => text.includes(term));
        return { id: String(item?.id || ""), name: String(item?.name || item?.title || item?.label || item?.id || "Available resource"), status: String(item?.status || "registered"), matchedTerms, score: matchedTerms.length };
      }).filter(item => item.id && item.score > 0).sort((a,b) => b.score-a.score).slice(0,5);
    } catch { return []; }
  }
  async function analyze(request) {
    const text = String(request || "").trim();
    if (!text || text.length > 8000) throw new Error("Capability discovery requires a request of 1–8000 characters.");
    const matches = rank(text);
    const terms = words(text);
    const existing = {
      agents: inventoryMatches(agents, terms, ["id","name","description","role"]),
      workflows: inventoryMatches(workflows, terms, ["id","title","summary"]),
      extensions: inventoryMatches(extensions, terms, ["id","name","version"]),
      mcpServers: inventoryMatches(mcpRegistry, terms, ["id","name","endpoint"])
    };
    const resourceCount = Object.values(existing).reduce((total, items) => total + items.length, 0);
    const totalMatches = matches.length + resourceCount;
    const actionable = ACTION_INTENT.test(text);
    const risk = classifyRisk(text);
    const strategy = totalMatches > 1 ? "compose_existing" : totalMatches === 1 ? "reuse_existing" : (actionable ? "generate_missing_capability" : "answer_without_new_capability");
    const coverage = totalMatches === 0 ? "missing" : (totalMatches > 2 ? "possible_partial" : "candidate_found");
    const availability = [];
    for (const match of matches.slice(0, 5)) {
      try {
        const state = await actionEngine.getAvailability(match.id);
        availability.push({ capabilityId: match.id, available: state.available === true, reason: state.reason || null });
      } catch (error) {
        availability.push({ capabilityId: match.id, available: false, reason: String(error?.message || "Availability could not be checked.").slice(0, 200) });
      }
    }
    return Object.freeze({
      request: text, actionable, risk, strategy, coverage, matches, existingResources: existing,
      availability, missingIntegrations: strategy === "generate_missing_capability" ? missingIntegrationHints(text) : [],
      automaticGenerationAllowed: strategy === "generate_missing_capability" && (risk === "low" || risk === "medium"),
      requiresHumanApproval: strategy === "generate_missing_capability" && (risk === "high" || risk === "critical"),
      generatedCodeAllowed: false, permissionGrantAllowed: false, productionPublicationAllowed: false,
      analysedAt: new Date(now()).toISOString()
    });
  }
  async function prepare(request) {
    const analysis = await analyze(request);
    if (!analysis.actionable || analysis.strategy !== "generate_missing_capability") return Object.freeze({ status: "no_generation_needed", analysis, draft: null });
    if (analysis.requiresHumanApproval) {
      return Object.freeze({ status: "approval_required", analysis, draft: null, note: "This request is sensitive. AURORA will not generate a capability proposal until the user reviews and approves the scope." });
    }
    const title = "Capability proposal: " + String(request).trim().replace(/\s+/g, " ").slice(0, 86);
    const draft = sandbox.createDraft({
      id: "cap-" + slug(request) + "-" + Number(now()).toString(36),
      title,
      summary: "A declarative proposal generated from the user's request. It contains no executable code and cannot perform actions until a trusted adapter is separately implemented and verified.",
      risk: analysis.risk,
      source: "automatic_gap_analysis",
      gap: "AURORA could not find a registered capability that fully covers this request.",
      missingIntegrations: analysis.missingIntegrations,
      steps: []
    });
    try { events?.publish?.("capability.gap_proposed", { draftId: draft.id, risk: analysis.risk }, { source: "capability_discovery" }); } catch {}
    return Object.freeze({ status: "sandbox_draft_created", analysis, draft, note: "AURORA prepared a sandbox-only capability blueprint. No code was generated or executed, no permissions were granted and no external action was taken." });
  }
  return Object.freeze({ analyze, prepare, rank });
}

export { createAuroraCapabilityDiscovery, classifyRisk as classifyAuroraCapabilityRisk };
