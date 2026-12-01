/**
 * Deterministic team selection for AURORA's Agents chat mode.
 * Only selects registered built-in agents; execution remains bounded by the
 * shared agent orchestrator and each agent's own adapter/permission contract.
 */
const ROUTES = [
  { test: /\\b(search|research|investigate|latest|current|sources|compare sources|news|browse)\\b/i, ids: ["research", "knowledge", "planner"] },
  { test: /\\b(study|learn|lesson|homework|revision|quiz|teach|school|subject)\\b/i, ids: ["school", "knowledge", "planner"] },
  { test: /\\b(remember|memory|saved note|what did i say|previous conversation|knowledge base)\\b/i, ids: ["memory", "knowledge", "planner"] },
  { test: /\\b(remind|routine|schedule|automate|automation|workflow|recurring)\\b/i, ids: ["automation", "productivity", "planner"] },
  { test: /\\b(phone|android|device|settings|permission|location|bluetooth|notification)\\b/i, ids: ["device", "security", "planner"] },
  { test: /\\b(write|draft|document|report|essay|proposal|email|rewrite|proofread)\\b/i, ids: ["writing", "knowledge", "planner"] },
  { test: /\\b(app|website|web app|code|coding|debug|software|project|build|implement|design)\\b/i, ids: ["planner", "security", "writing"] }
];

export function selectAuroraAgentsForMode(request, availableAgentIds = []) {
  const text = String(request || "").trim();
  if (!text) return [];
  const available = new Set((Array.isArray(availableAgentIds) ? availableAgentIds : []).map(id => String(id)));
  const route = ROUTES.find(item => item.test.test(text));
  const preferred = route ? route.ids : ["planner", "knowledge", "productivity"];
  const selected = preferred.filter(id => available.has(id));
  // A custom installation may not include the standard planner. Use the
  // first available built-ins rather than fabricating an agent identifier.
  if (!selected.length) return [...available].slice(0, 3);
  return [...new Set(selected)].slice(0, 3);
}
