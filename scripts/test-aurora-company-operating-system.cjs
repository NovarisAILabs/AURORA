const assert = require("node:assert/strict");

(async () => {
  const { createAuroraActionEngine } = await import("../src/core/aurora-action-engine.js");
  const { createAuroraTaskOrchestrator } = await import("../src/core/aurora-task-orchestrator.js");
  const { createAuroraCompanyOperatingSystem, AURORA_COMPANY_DEPARTMENTS, AURORA_COMPANY_ROLE_TEMPLATES } = await import("../src/core/aurora-company-operating-system.js");
  const engine = createAuroraActionEngine({ approve: async () => ({ approved: true }) });
  let reads = 0, writes = 0;
  engine.registerCapability({ id: "test.company.read", label: "Read report", risk: "low", readOnly: true, execute: async () => { reads++; return { ok: true }; }, verify: async result => result.ok });
  engine.registerCapability({ id: "test.company.write", label: "Send update", risk: "medium", approvalRequired: true, execute: async () => { writes++; return { sent: true }; } });
  engine.registerCapability({ id: "test.company.other", label: "Other read", risk: "low", readOnly: true, execute: async () => ({ ok: true }) });
  const tasks = createAuroraTaskOrchestrator(engine, { createId: () => "mission-one" });
  const os = createAuroraCompanyOperatingSystem({ actionEngine: engine, taskOrchestrator: tasks });
  assert.equal(AURORA_COMPANY_DEPARTMENTS.length, 12);
  assert.equal(AURORA_COMPANY_ROLE_TEMPLATES.length, 25);
  assert.throws(() => os.createCompany({ name: "X", purpose: "tiny" }), /purpose/i);
  const company = os.createCompany({ id: "company-demo", name: "Demo Company", purpose: "A test company for governed mission planning." });
  assert.equal(company.departments.length, 12);
  const agent = os.createAgent(company.id, { templateId: "operations_manager", allowedCapabilities: ["test.company.read", "test.company.write"], autonomyMode: "supervised" });
  assert.equal(agent.departmentId, "operations");
  assert.equal(agent.executesArbitraryCode, false);
  assert.throws(() => os.createAgent(company.id, { templateId: "finance_analyst", allowedCapabilities: ["missing.capability"] }), /unknown capabilities/i);
  const mission = os.createMission({ companyId: company.id, agentId: agent.id, title: "Prepare and send update", outcome: "Read report and send approved update", steps: [
    { id: "read", capabilityId: "test.company.read" },
    { id: "send", capabilityId: "test.company.write", dependsOn: ["read"] }
  ] });
  assert.equal(mission.status, "prepared");
  assert.equal((await os.runMission(mission.id)).status, "confirmation_required");
  assert.equal(reads, 0);
  const result = await os.runMission(mission.id, { confirmed: true });
  assert.equal(result.status, "completed");
  assert.equal(result.verificationStatus, "partially_verified");
  assert.equal(reads, 1);
  assert.equal(writes, 1);
  const coverage = os.coverage(company.id);
  assert.equal(coverage.agentCount, 1);
  assert.equal(coverage.status, "foundation_only");
  assert.equal(coverage.externalIntegrations, "not_verified");
  const readonlyAgent = os.createAgent(company.id, { templateId: "risk_coordinator", autonomyMode: "autonomous_read_only", allowedCapabilities: ["test.company.write"] });
  assert.throws(() => os.createMission({ companyId: company.id, agentId: readonlyAgent.id, title: "Unsafe mission", steps: [{ capabilityId: "test.company.write" }] }), /read-only/i);
  assert.throws(() => os.createMission({ companyId: company.id, agentId: agent.id, title: "Out of scope", steps: [{ capabilityId: "test.company.other" }] }), /not authorised/i);
  assert.equal(os.listMissions(company.id).length, 1);
  console.log("AURORA Company OS tests passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
