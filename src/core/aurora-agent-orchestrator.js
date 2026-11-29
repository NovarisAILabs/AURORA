/**
 * Stage 5 — bounded multi-agent orchestration.
 * Agents provide structured results; this coordinator does not execute tools.
 * Any side-effecting work must be converted to a Task Orchestrator plan and confirmed separately.
 */
const MAX_AGENTS = 3;
const MAX_INPUT = 8000;
function createAuroraAgentOrchestrator({ agents, events = null, timeoutMs = 15000 } = {}) {
  if (!agents || typeof agents.run !== "function" || typeof agents.get !== "function") {
    throw new TypeError("Agent orchestration requires the shared AURORA agent registry.");
  }
  const deadline = Math.max(1000, Math.min(30000, Number(timeoutMs) || 15000));
  const active = new Map();
  function select(ids = []) {
    if (!Array.isArray(ids) || !ids.length || ids.length > MAX_AGENTS) throw new Error("Choose between one and three agents.");
    const unique = [...new Set(ids.map(x => String(x)))];
    if (unique.length !== ids.length) throw new Error("Agent assignments must be unique.");
    return unique.map(id => {
      const agent = agents.get(id);
      if (!agent) throw new Error("Unknown agent: " + id);
      return agent;
    });
  }
  async function collaborate(input = {}) {
    const request = String(input.request || "").trim();
    if (!request || request.length > MAX_INPUT) throw new Error("A task request of 1–8000 characters is required.");
    const selected = select(input.agentIds || []);
    const taskId = String(input.taskId || "agent-task-" + Date.now().toString(36)).slice(0, 80);
    if (active.has(taskId)) return active.get(taskId);
    const controller = new AbortController();
    const work = (async () => {
      events?.publish?.("agents.collaboration_started", { taskId, agents: selected.map(x => x.id) }, { source: "agent_orchestrator" });
      const results = await Promise.all(selected.map(async agent => {
        let timerHandle;
        const timer = new Promise(resolve => { timerHandle = setTimeout(() => resolve({ status: "timeout", agentId: agent.id }), deadline); });
        try {
          const run = Promise.resolve(agents.run(agent.id, request, { taskId, signal: controller.signal, collaboration: true }));
          const result = await Promise.race([run, timer]);
          return Object.freeze({ agentId: agent.id, ...result });
        } catch (error) {
          return Object.freeze({ agentId: agent.id, status: "failed", errorCode: /^[A-Z0-9_]{2,64}$/.test(String(error?.code || "")) ? error.code : "AGENT_FAILED" });
        } finally { if (timerHandle) clearTimeout(timerHandle); }
      }));
      const completed = results.filter(x => x.status === "completed" || x.status === "completed_with_warnings");
      const output = Object.freeze({ taskId, status: completed.length === results.length ? "completed" : completed.length ? "partial" : "unavailable", results, actionsExecuted: false, note: "Agent collaboration produced results only. No external or device actions were executed." });
      events?.publish?.("agents.collaboration_finished", { taskId, status: output.status, completed: completed.length, total: results.length }, { source: "agent_orchestrator" });
      return output;
    })();
    active.set(taskId, work);
    try { return await work; } finally { active.delete(taskId); }
  }
  return Object.freeze({ collaborate, select, active: () => [...active.keys()], maxAgents: MAX_AGENTS });
}
export { createAuroraAgentOrchestrator };
