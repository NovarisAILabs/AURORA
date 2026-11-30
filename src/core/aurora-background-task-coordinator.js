/**
 * Stage 3 — bounded background task coordination.
 * Only explicitly confirmed plans enter the queue. Execution still flows
 * through the shared Task Orchestrator and Action Engine. The task journal
 * persists recovery metadata; interrupted work is never replayed automatically.
 */
function createAuroraBackgroundTaskCoordinator({ tasks, journal = null, events = null, maxConcurrent = 2 } = {}) {
  if (!tasks || typeof tasks.getPlan !== "function" || typeof tasks.runPlan !== "function" || typeof tasks.cancelPlan !== "function") throw new TypeError("Background tasks require the shared AURORA Task Orchestrator.");
  const concurrency = Math.max(1, Math.min(3, Number(maxConcurrent) || 2));
  const queue = [];
  const jobs = new Map();
  const active = new Map();
  const history = [];
  const publish = (type, job, extra = {}) => events?.publish?.(type, { taskId: job.taskId, status: job.status, ...extra }, { source: "background_task_coordinator" });
  const snapshot = job => Object.freeze({ taskId: job.taskId, status: job.status, queuedAt: job.queuedAt, startedAt: job.startedAt || null, finishedAt: job.finishedAt || null, result: job.result || null, errorCode: job.errorCode || null });
  function finish(job, status, result = null, error = null) {
    job.status = status; job.result = result;
    job.errorCode = error && /^[A-Z0-9_]{2,80}$/.test(String(error.code || "")) ? String(error.code) : null;
    job.finishedAt = new Date().toISOString(); active.delete(job.taskId);
    history.unshift(snapshot(job)); history.splice(50);
    publish("background_task.finished", job, { verificationStatus: result?.verificationStatus || "unknown" });
    pump();
  }
  function pump() {
    while (active.size < concurrency && queue.length) {
      const job = queue.shift(); if (job.status !== "queued") continue;
      job.status = "running"; job.startedAt = new Date().toISOString(); active.set(job.taskId, job); publish("background_task.started", job);
      Promise.resolve(tasks.runPlan(job.taskId, { confirmed: true })).then(result => finish(job, result?.status || "unknown", result || null)).catch(error => finish(job, "failed", null, error));
    }
  }
  function start(taskId, options = {}) {
    const id = String(taskId || "");
    if (options.confirmed !== true) return Object.freeze({ taskId: id || null, status: "confirmation_required", requiresFreshConfirmation: true });
    if (!id || !tasks.getPlan(id)) return Object.freeze({ taskId: id || null, status: "invalid_plan" });
    const existing = jobs.get(id); if (existing && ["queued", "running"].includes(existing.status)) return snapshot(existing);
    const job = { taskId: id, status: "queued", queuedAt: new Date().toISOString(), result: null };
    jobs.set(id, job); queue.push(job); publish("background_task.queued", job, { queuePosition: queue.length }); pump();
    return snapshot(job);
  }
  function cancel(taskId) {
    const id = String(taskId || ""), job = jobs.get(id); if (!job) return false;
    if (job.status === "queued") { const index = queue.indexOf(job); if (index >= 0) queue.splice(index, 1); job.status = "cancelled"; job.finishedAt = new Date().toISOString(); history.unshift(snapshot(job)); history.splice(50); publish("background_task.cancelled", job); return true; }
    if (job.status === "running") return tasks.cancelPlan(id);
    return false;
  }
  function get(taskId) {
    const id = String(taskId || ""), live = jobs.get(id); if (live) return snapshot(live);
    const saved = journal?.get?.(id); return saved ? Object.freeze({ taskId: id, status: saved.status === "running" ? "interrupted" : (saved.status || "needs_review"), persisted: true, requiresFreshConfirmation: true, recovery: journal.inspectRecovery?.(id) || null }) : null;
  }
  function list() {
    const live = [...jobs.values()].map(snapshot);
    const persisted = (journal?.list?.() || []).filter(item => !jobs.has(item.taskId)).map(item => ({ taskId: item.taskId, status: item.status === "running" ? "interrupted" : (item.status || "needs_review"), persisted: true, requiresFreshConfirmation: true, updatedAt: item.updatedAt || null }));
    return [...live, ...persisted].slice(0, 100);
  }
  return Object.freeze({ start, cancel, get, list, active: () => [...active.keys()], queued: () => queue.map(job => job.taskId), maxConcurrent: concurrency });
}
export { createAuroraBackgroundTaskCoordinator };