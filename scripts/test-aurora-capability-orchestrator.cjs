const assert = require("node:assert/strict");
(async () => {
  const { createAuroraCapabilityOrchestrator } = await import("../src/core/aurora-capability-orchestrator.js");
  const capabilities = [
    { id: "web.search", label: "Search the web", category: "research", description: "Find sources", risk: "low", approvalRequired: false },
    { id: "code.workspace", label: "Code workspace", category: "development", description: "Edit project code", risk: "medium", approvalRequired: true }
  ];
  const engine = { listCapabilities: () => capabilities, getAvailability: async id => ({ available: true, status: "ready", id }) };
  const orchestrator = createAuroraCapabilityOrchestrator({
    actionEngine: engine,
    agents: { list: () => [{ id: "developer", name: "Developer Agent", description: "Build and debug code", status: "available" }] },
    extensions: { list: () => [{ id: "sample", name: "Sample Extension", capabilities: ["web.search"], status: "installed" }] },
    integrations: { list: () => [{ id: "google", name: "Google Drive", capabilities: ["files.read"], status: "connected", transport: "oauth" }] },
    mcp: { list: () => [{ id: "demo", name: "Demo MCP", status: "connected" }] },
    workflows: { list: () => [{ id: "daily", title: "Daily workflow", summary: "Daily tasks" }] },
    now: () => "2026-11-29T00:00:00.000Z"
  });
  const found = orchestrator.discover("build a website");
  assert.ok(found.results.some(item => item.id === "code.workspace"));
  assert.ok(found.results.some(item => item.id === "agent:developer"));
  assert.equal(orchestrator.recommend("research this topic").recommendations.some(item => item.id === "web.search"), true);
  assert.equal((await orchestrator.availability("web.search")).available, true);
  const report = await orchestrator.inspect();
  assert.equal(report.actionCapabilities, 2);
  assert.equal(report.agents, 1);
  assert.equal(report.extensions, 1);
  assert.equal(report.integrations, 1);
  assert.equal(report.mcpServers, 1);
  assert.equal(report.workflows, 1);
  assert.equal(orchestrator.discover("nothing relevant").results.length, 0);
  console.log("AURORA capability orchestrator tests passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
