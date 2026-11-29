/**
 * Stage 4 — independent specialist-agent execution receipts.
 * Dispatches to registered executors and never converts unavailable adapters
 * into successful completions.
 */
function createAuroraAgentExecutionService({ agents, events = null, now = () => new Date().toISOString(), createId = () => globalThis.crypto?.randomUUID?.() || "agent-run-" + Date.now().toString(36) } = {}) {
  if (!agents || typeof agents.get !== "function" || typeof agents.run !== "function") throw new TypeError("Agent execution requires the shared AURORA Agent Registry.");
  const active = new Map(), records = [];
  const emit = (type, record, extra = {}) => events?.publish?.(type, { executionId: record.executionId, agentId: record.agentId, status: record.status, ...extra }, { source: "agent_execution_service" });
  const publicRecord = record => Object.freeze({ executionId: record.executionId, agentId: record.agentId, agentName: record.agentName, status: record.status, startedAt: record.startedAt, finishedAt: record.finishedAt || null, reason: record.reason || null, result: record.result || null });
  async function run(agentId, request, context = {}) {
    const id = String(agentId || ""), agent = agents.get(id);
    if (!agent) return Object.freeze({ executionId: null, agentId: id, status: "not_found", reason: "That agent is not registered." });
    const input = String(request || "").trim();
    if (!input || input.length > 8000) return Object.freeze({ executionId: null, agentId: id, status: "invalid_input", reason: "Agent requests must contain 1–8000 characters." });
    const record = { executionId: String(createId()), agentId: id, agentName: agent.name, status: "running", startedAt: now(), result: null };
    active.set(record.executionId, record); emit("agent.execution_started", record);
    try {
      const outcome = await agents.run(id, input, { ...context, executionId: record.executionId });
      record.status = typeof outcome?.result?.status === "string" && outcome.status === "completed" ? outcome.result.status : (typeof outcome?.status === "string" ? outcome.status : "completed");
      record.result = outcome?.result ?? outcome ?? null;
      if (record.status !== "completed" && record.status !== "completed_with_warnings") record.reason = outcome?.reason || outcome?.result?.reason || outcome?.result?.note || outcome?.note || "The agent did not report a completed execution.";
      record.finishedAt = now(); emit("agent.execution_finished", record, { resultKind: outcome?.result?.kind || outcome?.kind || null });
      return publicRecord(record);
    } catch (error) {
      record.status = "failed"; record.reason = "The agent executor failed before returning a result.";
      record.errorCode = /^[A-Z0-9_]{2,80}$/.test(String(error?.code || "")) ? String(error.code) : "AGENT_EXECUTOR_FAILED";
      record.finishedAt = now(); emit("agent.execution_failed", record, { errorCode: record.errorCode }); return publicRecord(record);
    } finally { active.delete(record.executionId); records.unshift(publicRecord(record)); records.splice(100); }
  }
  const get = id => active.has(String(id)) ? publicRecord(active.get(String(id))) : records.find(item => item.executionId === String(id)) || null;
  const list = (limit = 20) => records.slice(0, Math.max(1, Math.min(100, Number(limit) || 20)));
  return Object.freeze({ run, get, list, active: () => [...active.values()].map(publicRecord) });
}
export { createAuroraAgentExecutionService };