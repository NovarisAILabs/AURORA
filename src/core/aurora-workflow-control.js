/**
 * Stage 4 — workflow control plane.
 * Reuses AURORA's saved workflow registry, task orchestrator and reminder scheduler.
 * A due reminder never runs actions; each run requires a fresh explicit confirmation.
 */
function createAuroraWorkflowControl({ workflows, tasks, routines } = {}) {
  if (!workflows || typeof workflows.save !== "function" || typeof workflows.list !== "function" ||
      !tasks || typeof tasks.createPlan !== "function" || typeof tasks.runPlan !== "function") {
    throw new TypeError("Workflow control requires AURORA's existing workflow registry and task orchestrator.");
  }
  function save(input = {}, capabilities = []) {
    return workflows.save(input, capabilities);
  }
  function list() { return workflows.list(); }
  function inspect(id, capabilities = []) {
    const workflow = workflows.get(id);
    if (!workflow) return null;
    const available = new Map(capabilities.map(item => [item.id, item]));
    return Object.freeze({ ...workflow, steps: workflow.steps.map(step => {
      const capability = available.get(step.capabilityId);
      return Object.freeze({ ...step, availability: capability ? "available" : "unavailable",
        risk: capability?.risk || "unknown", approvalRequired: capability?.approvalRequired !== false });
    }) });
  }
  function preview(id, capabilities = []) {
    const workflow = workflows.get(id);
    if (!workflow) throw new Error("Saved workflow was not found.");
    const plan = workflows.instantiate(id, capabilities, tasks);
    return tasks.runPlan(plan, { confirmed: false });
  }
  async function run(id, { confirmed = false } = {}, capabilities = []) {
    if (confirmed !== true) return preview(id, capabilities);
    const plan = workflows.instantiate(id, capabilities, tasks);
    return tasks.runPlan(plan, { confirmed: true });
  }
  async function schedule(id, at, { approved = false } = {}) {
    if (!routines || typeof routines.schedule !== "function") return { scheduled: false, reason: "Routine reminders are not available on this device." };
    if (approved !== true) throw Object.assign(new Error("Explicit approval is required to schedule a workflow reminder."), { code: "APPROVAL_REQUIRED" });
    const result = await routines.schedule({ workflowId: id, at, approved: true });
    return { scheduled: true, routine: result };
  }
  async function cancelSchedule(id) {
    if (!routines || typeof routines.cancel !== "function") return { cancelled: false, reason: "Routine reminders are unavailable." };
    return routines.cancel(id);
  }
  function schedules() { return routines?.list?.() || []; }
  return Object.freeze({ save, list, inspect, preview, run, schedule, cancelSchedule, schedules });
}
export { createAuroraWorkflowControl };
