# AURORA Developer Workspace

## Product direction

AURORA should provide one first-party creation and engineering environment rather than a collection of links to other assistants. The workspace combines document/canvas authoring, repository-aware engineering, controlled execution, previews, verification and specialist collaboration behind the existing AURORA identity, model routing, memory controls and Universal Action Engine.

The goal is capability convergence, not a UI or implementation clone of any other product. AURORA owns its interaction model, permission system, project context and action receipts.

## Unified workspace surfaces

- **Project overview:** project identity, connected repository, branch, active task, recent changes and environment health.
- **Editor:** multi-file code and document editing, structured diffs, diagnostics, safe search/replace and undoable change sets.
- **Canvas:** editable documents, diagrams, plans, UI mockups and generated artifacts with preview and export.
- **Browser preview:** isolated project preview with responsive viewport controls and a clear distinction between preview and production.
- **Terminal:** isolated, resource-limited execution environment; commands and network access are policy-controlled and logged.
- **Tests and builds:** run approved test/build commands, stream actual output, retain exit codes and produce verifiable artifacts.
- **Repository operations:** connect GitHub through a server-side, least-privilege installation; inspect branches/files/commits; create a working branch; propose diffs; commit and open a PR only after approval.
- **Agent team:** Developer, Designer, Researcher, Tester and Documentation specialists share a project task contract and hand off artifacts, not unverified claims.
- **Model choice:** automatic routing by task with optional explicit provider/model choice. Provider credentials remain server-side.

## Execution and safety contract

1. Read-only repository inspection can be separately permissioned from writes.
2. Changes are prepared as a diff/change set before applying them.
3. File writes, shell commands, dependency installation, network access, commits, pushes and deployment each have distinct capability and approval scopes.
4. The terminal runs in an isolated environment with CPU, memory, time, filesystem and network limits.
5. Secrets are injected only server-side, redacted from logs and never copied into prompts or browser storage.
6. Tests/builds report actual command, exit code, bounded logs and artifact identifiers.
7. A completed action is not called verified unless a registered verification adapter confirms its outcome.
8. Deployment is a separate, explicitly approved action; a successful local build is not a deployment.
9. Agents share only task-relevant context. Project memory and provider access remain scoped and inspectable.

## Current implementation status

### Available now in this branch
- AURORA's existing shared Action Engine and preview-first Task Orchestrator.
- Explicit task confirmation, per-capability approval gates, cancellation, idempotency-aware retries and verification receipts.
- Existing specialist-agent coordination and provider routing.
- A first Developer Workspace surface in the Agents hub with local draft files, editor/canvas preview, local save and file export.

### Not connected yet
- Trusted GitHub repository adapter inside the AURORA app runtime.
- Isolated terminal/code execution service.
- Actual test/build runner and artifact store.
- Repository diff application, commit/PR operations and deployment adapter.
- Full diagram/UI canvas renderer and browser preview environment.

The current Developer Workspace explicitly labels these integrations as unavailable. Local drafts are not repository changes; no terminal command, test, build, commit or deployment is implied by the UI.

## Delivery sequence

1. Verify the existing planner → pending task → confirmation → Action Engine path with end-to-end tests.
2. Add a least-privilege GitHub App/OAuth adapter and read-only repository explorer.
3. Add a change-set/diff workflow with approved file writes on a dedicated working branch.
4. Add an isolated execution service with bounded commands and audit receipts.
5. Add test/build orchestration and artifact verification.
6. Add live preview, richer canvas tools and coordinated Designer/Tester/Documentation handoffs.
7. Add separately approved commit, pull-request and deployment capabilities.

No production credentials or secrets belong in this repository or the client bundle.
