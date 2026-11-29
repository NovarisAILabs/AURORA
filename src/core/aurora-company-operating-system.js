/**
 * AURORA Company Operating System.
 *
 * A governed organisation model that composes existing agents, capabilities,
 * task planning and approval gates. It does not create hidden permissions,
 * execute arbitrary agent code, or claim to connect to external business
 * systems. All missions execute through the shared Action Engine.
 */
const DEPARTMENTS = Object.freeze([
  { id: "executive", name: "Executive Office", purpose: "Company goals, priorities, decision briefs and cross-team coordination.", roles: ["chief_of_staff", "strategy_analyst"] },
  { id: "operations", name: "Operations", purpose: "Processes, service delivery, scheduling, vendor coordination and operational reporting.", roles: ["operations_manager", "process_analyst"] },
  { id: "finance", name: "Finance", purpose: "Budget analysis, expense classification, forecasting support and finance reporting.", roles: ["finance_analyst", "accounts_assistant"] },
  { id: "people", name: "People and HR", purpose: "Workforce planning, onboarding materials, policy guidance and people operations support.", roles: ["people_operations", "recruiting_coordinator"] },
  { id: "sales", name: "Sales and Revenue", purpose: "Lead research, sales preparation, pipeline summaries and proposal drafting.", roles: ["sales_researcher", "sales_coordinator"] },
  { id: "marketing", name: "Marketing", purpose: "Market research, campaign planning, content preparation and performance analysis.", roles: ["market_analyst", "campaign_planner"] },
  { id: "customer", name: "Customer Experience", purpose: "Customer enquiry classification, support drafts, feedback analysis and escalation.", roles: ["support_specialist", "customer_insights"] },
  { id: "engineering", name: "Engineering and Product", purpose: "Product planning, code review support, QA coordination and release readiness.", roles: ["product_manager", "engineering_coordinator", "quality_reviewer"] },
  { id: "procurement", name: "Procurement and Supply", purpose: "Supplier research, quote comparison, purchase request preparation and inventory reporting.", roles: ["supplier_researcher", "procurement_coordinator"] },
  { id: "legal_compliance", name: "Legal and Compliance", purpose: "Policy research, obligation tracking and document issue spotting for qualified review.", roles: ["compliance_analyst", "policy_researcher"] },
  { id: "security", name: "Security and Risk", purpose: "Security posture reviews, incident triage preparation and risk monitoring.", roles: ["security_analyst", "risk_coordinator"] },
  { id: "data", name: "Data and Intelligence", purpose: "Business intelligence, data quality checks, reporting and decision support.", roles: ["data_analyst", "research_lead"] }
]);

const ROLE_TEMPLATES = Object.freeze([
  { id: "chief_of_staff", name: "Chief of Staff", departmentId: "executive", purpose: "Turns approved company priorities into coordinated plans, decision briefs and follow-ups.", deliverables: ["weekly priorities", "decision briefs", "cross-team status reports"] },
  { id: "strategy_analyst", name: "Strategy Analyst", departmentId: "executive", purpose: "Researches strategic options and compares assumptions, risks and evidence.", deliverables: ["strategy brief", "options comparison", "risk register"] },
  { id: "operations_manager", name: "Operations Manager", departmentId: "operations", purpose: "Maps operational processes, finds bottlenecks and coordinates approved improvements.", deliverables: ["SOP drafts", "operational dashboard inputs", "blocker report"] },
  { id: "process_analyst", name: "Process Analyst", departmentId: "operations", purpose: "Analyses workflows and recommends measurable process improvements.", deliverables: ["process map", "cycle-time analysis", "improvement proposal"] },
  { id: "finance_analyst", name: "Finance Analyst", departmentId: "finance", purpose: "Prepares reconciled financial summaries, budget scenarios and variance explanations from authorised records.", deliverables: ["budget summary", "variance report", "cash-flow scenario"] },
  { id: "accounts_assistant", name: "Accounts Assistant", departmentId: "finance", purpose: "Organises invoice and expense records and prepares reconciliation work for review.", deliverables: ["expense classification", "invoice checklist", "reconciliation draft"] },
  { id: "people_operations", name: "People Operations Partner", departmentId: "people", purpose: "Prepares onboarding, policy and workforce-planning materials without making employment decisions.", deliverables: ["onboarding pack", "policy checklist", "workforce plan"] },
  { id: "recruiting_coordinator", name: "Recruiting Coordinator", departmentId: "people", purpose: "Organises role requirements, interview logistics and candidate communications for human review.", deliverables: ["role scorecard", "interview pack", "candidate status summary"] },
  { id: "sales_researcher", name: "Sales Researcher", departmentId: "sales", purpose: "Researches potential customers and prepares evidence-based account briefs.", deliverables: ["account brief", "lead research", "meeting preparation"] },
  { id: "sales_coordinator", name: "Sales Coordinator", departmentId: "sales", purpose: "Maintains sales workflow summaries and prepares proposals and follow-up drafts.", deliverables: ["pipeline summary", "proposal draft", "follow-up queue"] },
  { id: "market_analyst", name: "Market Analyst", departmentId: "marketing", purpose: "Researches markets, competitors and audience signals with source attribution.", deliverables: ["competitor brief", "audience insights", "market report"] },
  { id: "campaign_planner", name: "Campaign Planner", departmentId: "marketing", purpose: "Prepares campaign briefs, content calendars and measurement plans.", deliverables: ["campaign brief", "content calendar", "measurement plan"] },
  { id: "support_specialist", name: "Customer Support Specialist", departmentId: "customer", purpose: "Classifies enquiries, retrieves approved knowledge and drafts support responses for review.", deliverables: ["ticket triage", "response drafts", "escalation summary"] },
  { id: "customer_insights", name: "Customer Insights Analyst", departmentId: "customer", purpose: "Finds recurring customer issues and prepares service-quality reports.", deliverables: ["feedback themes", "service report", "issue trend analysis"] },
  { id: "product_manager", name: "Product Manager", departmentId: "engineering", purpose: "Turns product goals into scoped requirements, milestones and acceptance criteria.", deliverables: ["product brief", "roadmap proposal", "acceptance criteria"] },
  { id: "engineering_coordinator", name: "Engineering Coordinator", departmentId: "engineering", purpose: "Coordinates development tasks, repository research, implementation plans and build status.", deliverables: ["technical plan", "issue breakdown", "release notes draft"] },
  { id: "quality_reviewer", name: "Quality Reviewer", departmentId: "engineering", purpose: "Checks deliverables against explicit acceptance criteria and reports test evidence and gaps.", deliverables: ["QA report", "test matrix", "release readiness report"] },
  { id: "supplier_researcher", name: "Supplier Researcher", departmentId: "procurement", purpose: "Researches suppliers and compares documented offers without committing purchases.", deliverables: ["supplier shortlist", "quote comparison", "vendor due diligence notes"] },
  { id: "procurement_coordinator", name: "Procurement Coordinator", departmentId: "procurement", purpose: "Prepares purchase requests and tracks approvals, delivery and inventory status.", deliverables: ["purchase request", "delivery tracker", "inventory report"] },
  { id: "compliance_analyst", name: "Compliance Analyst", departmentId: "legal_compliance", purpose: "Tracks obligations and flags policy or regulatory questions for qualified human review.", deliverables: ["compliance checklist", "obligation register", "issue brief"] },
  { id: "policy_researcher", name: "Policy Researcher", departmentId: "legal_compliance", purpose: "Researches policies and prepares source-linked summaries without providing legal sign-off.", deliverables: ["policy brief", "source register", "review questions"] },
  { id: "security_analyst", name: "Security Analyst", departmentId: "security", purpose: "Reviews authorised security signals and prepares incident and remediation briefs.", deliverables: ["risk assessment", "incident brief", "remediation checklist"] },
  { id: "risk_coordinator", name: "Risk Coordinator", departmentId: "security", purpose: "Maintains risk registers, tracks mitigations and escalates overdue controls.", deliverables: ["risk register", "control status", "escalation report"] },
  { id: "data_analyst", name: "Data Analyst", departmentId: "data", purpose: "Analyses approved business data and prepares reproducible reports.", deliverables: ["KPI report", "data quality report", "trend analysis"] },
  { id: "research_lead", name: "Research Lead", departmentId: "data", purpose: "Coordinates multi-source research and records evidence, uncertainty and open questions.", deliverables: ["research dossier", "evidence map", "executive summary"] }
]);

const AUTONOMY_MODES = Object.freeze(["assist", "supervised", "autonomous_read_only"]);
const SAFE_ID = /^[a-z][a-z0-9_.-]{2,63}$/;
const MAX_MISSION_STEPS = 8;

function createAuroraCompanyOperatingSystem({ actionEngine, taskOrchestrator, events = null, now = () => new Date().toISOString() } = {}) {
  if (!actionEngine?.listCapabilities || !taskOrchestrator?.createPlan || !taskOrchestrator?.runPlan) {
    throw new TypeError("AURORA Company OS requires the shared Action Engine and Task Orchestrator.");
  }
  const companies = new Map();
  const agents = new Map();
  const missions = new Map();
  const capabilityMap = () => new Map(actionEngine.listCapabilities().map(item => [item.id, item]));
  const emit = (type, payload) => { try { events?.publish?.(type, payload, { source: "company_operating_system" }); } catch {} };

  function createCompany(input = {}) {
    const name = String(input.name || "").trim();
    const purpose = String(input.purpose || "").trim();
    if (name.length < 2 || name.length > 100 || purpose.length < 10 || purpose.length > 500) {
      throw new Error("Company name and a clear purpose (10–500 characters) are required.");
    }
    const id = String(input.id || "company-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36))).toLowerCase();
    if (!SAFE_ID.test(id) || companies.has(id)) throw new Error("Company ID is invalid or already exists.");
    const company = Object.freeze({ id, name, purpose, createdAt: now(), status: "active", departments: DEPARTMENTS.map(item => item.id) });
    companies.set(id, company);
    emit("company.created", { companyId: id });
    return company;
  }

  function listDepartments() { return DEPARTMENTS.map(item => ({ ...item })); }
  function listRoleTemplates(departmentId = null) {
    return ROLE_TEMPLATES.filter(item => !departmentId || item.departmentId === String(departmentId)).map(item => ({ ...item, deliverables: [...item.deliverables] }));
  }

  function createAgent(companyId, input = {}) {
    const company = companies.get(String(companyId));
    if (!company) throw new Error("Create or select a company before adding agents.");
    const template = ROLE_TEMPLATES.find(item => item.id === String(input.templateId));
    if (!template) throw new Error("Choose a supported AURORA company role template.");
    const id = String(input.id || company.id + "." + template.id).toLowerCase();
    if (!SAFE_ID.test(id) || agents.has(id)) throw new Error("Agent ID is invalid or already exists.");
    const autonomyMode = AUTONOMY_MODES.includes(input.autonomyMode) ? input.autonomyMode : "assist";
    const allowedCapabilities = Array.isArray(input.allowedCapabilities) ? [...new Set(input.allowedCapabilities.map(String))] : [];
    const known = capabilityMap();
    const unknown = allowedCapabilities.filter(capabilityId => !known.has(capabilityId));
    if (unknown.length) throw new Error("Unknown capabilities: " + unknown.join(", "));
    const agent = Object.freeze({
      id, companyId: company.id, templateId: template.id, name: String(input.name || template.name).trim().slice(0, 80),
      departmentId: template.departmentId, purpose: template.purpose, autonomyMode,
      allowedCapabilities: Object.freeze(allowedCapabilities),
      status: "active", createdAt: now(), executesArbitraryCode: false,
      permissionPolicy: "explicit_capability_allowlist",
      autonomyNote: autonomyMode === "autonomous_read_only"
        ? "Read-only autonomy is a requested mode only; it remains unavailable until every assigned connector proves read-only behaviour."
        : autonomyMode === "supervised" ? "Each mission requires explicit user confirmation and capability-level approvals."
        : "Assist mode prepares work for review; it does not run missions."
    });
    agents.set(id, agent);
    emit("company.agent_created", { companyId: company.id, agentId: id, departmentId: template.departmentId });
    return agent;
  }

  function listAgents(companyId) {
    return [...agents.values()].filter(item => !companyId || item.companyId === String(companyId)).map(item => ({ ...item, allowedCapabilities: [...item.allowedCapabilities] }));
  }

  function createMission(input = {}) {
    const company = companies.get(String(input.companyId));
    const agent = agents.get(String(input.agentId));
    if (!company || !agent || agent.companyId !== company.id) throw new Error("Mission company and assigned agent must match.");
    const title = String(input.title || "").trim();
    if (!title || title.length > 140) throw new Error("Mission title is required and must be under 140 characters.");
    if (!Array.isArray(input.steps) || input.steps.length < 1 || input.steps.length > MAX_MISSION_STEPS) throw new Error("A mission needs 1–8 steps.");
    const known = capabilityMap();
    for (const step of input.steps) {
      const capability = known.get(String(step?.capabilityId || ""));
      if (!capability) throw new Error("Mission contains an unavailable capability.");
      if (!agent.allowedCapabilities.includes(capability.id)) throw new Error("Agent is not authorised for capability: " + capability.id);
      if (agent.autonomyMode === "autonomous_read_only" && capability.readOnly !== true) {
        throw new Error("Autonomous mode is limited to capabilities explicitly certified as read-only.");
      }
      if (["high", "critical"].includes(capability.risk) && capability.approvalRequired === false) {
        throw new Error("High-risk capabilities must retain a mandatory approval gate.");
      }
    }
    const plan = taskOrchestrator.createPlan({
      title, summary: String(input.outcome || title).slice(0, 500),
      steps: input.steps.map((step, index) => ({ id: String(step.id || "step-" + (index + 1)), capabilityId: step.capabilityId, input: step.input || {}, dependsOn: step.dependsOn || [] }))
    });
    const mission = Object.freeze({
      id: plan.id, companyId: company.id, agentId: agent.id, title, outcome: String(input.outcome || title).slice(0, 500),
      status: "prepared", createdAt: now(), plan,
      governance: Object.freeze({ requiresExplicitRunConfirmation: true, capabilityApprovalsRemainActive: true, arbitraryCodeExecution: false })
    });
    missions.set(mission.id, mission);
    emit("company.mission_prepared", { companyId: company.id, agentId: agent.id, missionId: mission.id });
    return mission;
  }

  async function runMission(missionId, { confirmed = false } = {}) {
    const mission = missions.get(String(missionId));
    if (!mission) return { status: "not_found", missionId: String(missionId) };
    if (confirmed !== true) return { status: "confirmation_required", missionId: mission.id, title: mission.title, stepCount: mission.plan.steps.length };
    const result = await taskOrchestrator.runPlan(mission.plan, { confirmed: true });
    emit("company.mission_finished", { companyId: mission.companyId, agentId: mission.agentId, missionId: mission.id, status: result.status, verificationStatus: result.verificationStatus });
    return Object.freeze({ ...result, companyId: mission.companyId, agentId: mission.agentId, missionId: mission.id });
  }

  function coverage(companyId) {
    const company = companies.get(String(companyId));
    if (!company) return null;
    const companyAgents = listAgents(companyId);
    const capabilities = capabilityMap();
    const assigned = new Set(companyAgents.flatMap(agent => agent.allowedCapabilities));
    return Object.freeze({
      companyId: company.id,
      departmentCount: DEPARTMENTS.length,
      roleTemplateCount: ROLE_TEMPLATES.length,
      agentCount: companyAgents.length,
      capabilityCount: capabilities.size,
      assignedCapabilityCount: assigned.size,
      unassignedCapabilities: [...capabilities.keys()].filter(id => !assigned.has(id)),
      departmentsWithoutAgents: DEPARTMENTS.filter(department => !companyAgents.some(agent => agent.departmentId === department.id)).map(item => item.id),
      externalIntegrations: "not_verified",
      backgroundAutonomy: "not_enabled",
      status: "foundation_only"
    });
  }

  return Object.freeze({
    createCompany, listCompanies: () => [...companies.values()], listDepartments, listRoleTemplates,
    createAgent, listAgents, createMission, runMission, getMission: id => missions.get(String(id)) || null,
    listMissions: companyId => [...missions.values()].filter(item => !companyId || item.companyId === String(companyId)),
    coverage, autonomyModes: [...AUTONOMY_MODES], maxMissionSteps: MAX_MISSION_STEPS
  });
}

export { createAuroraCompanyOperatingSystem, DEPARTMENTS as AURORA_COMPANY_DEPARTMENTS, ROLE_TEMPLATES as AURORA_COMPANY_ROLE_TEMPLATES };
