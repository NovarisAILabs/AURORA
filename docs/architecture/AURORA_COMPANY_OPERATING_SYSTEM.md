# AURORA Company Operating System — foundation

## Purpose

AURORA Company OS models an organisation, its departments, specialist role templates, capability assignments, missions, execution receipts and governance boundaries. It composes the existing Action Engine and Task Orchestrator instead of creating a second execution path.

## Included in this foundation

- 12 department definitions covering executive, operations, finance, people, sales, marketing, customer experience, engineering/product, procurement, legal/compliance, security/risk and data/intelligence.
- 25 specialist role templates with explicit purposes and expected deliverables.
- Company and agent registration in the current runtime process.
- Per-agent explicit capability allowlists.
- Mission plans with up to eight ordered, dependency-aware steps.
- Mission execution routed through the shared Task Orchestrator and Action Engine.
- Explicit confirmation before mission execution; capability-level approval gates remain active.
- Read-only autonomy is fail-closed: a capability must explicitly declare `readOnly: true`.
- Coverage inspection identifies departments without agents and capabilities without an assigned agent.

## What this does not yet provide

This is a runtime foundation, not a complete company-running product. Company and mission records are currently in-memory and are not yet tenant-isolated or durable. It does not connect to accounting, payroll, banking, CRM, HRIS, ERP, inventory, email, calendar or customer-support providers unless a separately configured and tested capability exists. It does not run scheduled unattended missions, employ people, approve payments, sign contracts, make hiring/firing decisions, file taxes, or provide legal/accounting sign-off. The read-only autonomy mode is a policy placeholder and cannot be treated as enabled until connector behaviour is independently certified.

## Required next layers

1. Durable multi-tenant organisation store with row-level isolation, retention and export/delete controls.
2. Connector framework for CRM, email/calendar, accounting, ERP/inventory, HRIS, support desk, project management and cloud/dev tools.
3. Credential vault and OAuth lifecycle with least-privilege scopes and revocation.
4. Deterministic policy service with per-company roles, budgets, risk tiers and approval thresholds.
5. Durable workflow runtime with checkpoints, idempotency, retries, compensation and incident recovery.
6. Mission Control UI for org chart, agent roster, goals, tasks, approvals, evidence, costs and health.
7. Agent evaluation, sandboxing, red-team tests, monitoring and independent security review.
8. Provider-by-provider integration tests and real tenant acceptance tests before production claims.

## Reference projects and design lessons

These projects are research references, not copied dependencies. Review licenses and security posture before reusing code:

- [SOIT](https://github.com/soit-ai/soit): governed agent runtime, capability registry, budgets, audit and replay.
- [oc8](https://github.com/oc8-ai/oc8): isolated agents, business-system connectors and tenant-aware orchestration.
- [Portarium](https://github.com/45ck/Portarium): policy, approvals, controlled adapters and evidence.
- [Legate Agent](https://github.com/sanmaxdev/legate-agent): default-deny tool actions, connector controls and audit trail.
- [PaperClaw](https://github.com/karanbavari/paperclaw): company structure, agent roles, budgets and outcome tracking.

AURORA should implement its own typed interfaces and test contracts. Do not import another project's code without checking its license, dependencies, maintenance, security and fit.
