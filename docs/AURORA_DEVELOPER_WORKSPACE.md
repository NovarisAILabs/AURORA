# AURORA Shared Workspace and Developer Environment

## Product direction

AURORA provides one first-party workspace shared by chat, Pulse and specialist agents. It is not a separate developer application. The workspace owns project context, files, editor state, canvas/preview surfaces, activity and revision history. Agent-specific tools appear as panels inside this shared environment.

The goal is capability convergence, not a UI or implementation clone of another product. AURORA owns its interaction model, permission system, project context and action receipts.

## Implemented in this branch

### Stage 1 — Foundation verification
- Existing provider gateway and task-aware model routing are retained.
- Existing shared Action Engine and preview-first Task Orchestrator are retained.
- Task plans remain reviewable before execution and each capability enforces its own approval and permission contract.
- A dedicated Stage 1–2 acceptance command runs provider routing, task orchestrator, task planner, agent executor/factory contracts, shared workspace store tests and the Vite production build.

### Stage 2 — Shared workspace engine
- One workspace store is exposed through the shared `auroraRuntime.workspace` service.
- Projects have a shared project ID, description, files, activity and revision history.
- The same project data is used by the chat workspace and the Developer tab; storage is local-first on the current device and namespaced by the signed-in Supabase user ID (guest data uses a separate namespace).
- The chat header and chat quick-access panel open the shared workspace directly.
- Pulse tool shortcuts can open the same workspace through the main chat surface.
- Workspace panels include Overview, Files, Editor, Canvas, Preview, Activity and History.
- File creation, editing, saving, export and revision restoration operate on the shared project store.
- HTML preview is sandboxed without script or network permissions.
- Project-relative paths are validated; file size, project count, file count, revision and activity limits are enforced.
- Agent executors receive a read-only project context facade; they cannot write or delete workspace files through that context.

## Workspace panels

- **Overview:** active project, file count, recent activity and integration status.
- **Files:** project explorer and file creation.
- **Editor:** editable text/code files with explicit save and export.
- **Canvas:** readable preview of the selected artifact; richer interactive authoring belongs to the Creator stage.
- **Preview:** sandboxed static HTML preview. It does not execute scripts or access network resources.
- **Activity:** project changes and workspace actions.
- **History:** saved revisions with restore support.

## Execution and safety contract

1. Local workspace drafts are not repository changes.
2. Read-only repository inspection can be separately permissioned from writes.
3. Changes must be prepared as a diff/change set before applying repository writes.
4. File writes, shell commands, dependency installation, network access, commits, pushes and deployment each have distinct capability and approval scopes.
5. The terminal must run in an isolated, resource-limited environment with policy-controlled network access and audit logs.
6. Tests/builds must report actual commands, exit codes, bounded logs and verifiable artifact identifiers.
7. A completed action is not called verified unless a registered verification adapter confirms its outcome.
8. Deployment is a separate, explicitly approved action; a successful local build is not a deployment.
9. Agents share only task-relevant context. Project memory and provider access remain scoped and inspectable.
10. Generated or agent-authored code cannot change AURORA production infrastructure or grant itself permissions.

## Not connected yet

- Cross-device/cloud workspace synchronization.
- Trusted GitHub repository adapter inside the AURORA app runtime.
- Isolated terminal/code execution service.
- Actual test/build runner and artifact store.
- Repository diff application, commit/PR operations and deployment adapter.
- Full diagram/UI canvas renderer and interactive app preview.
- Agent-aware project task handoffs beyond the existing task planner/orchestrator contracts.

The UI must continue to identify unavailable integrations accurately. It must not imply that a local draft was pushed, a terminal command ran, tests passed, or a deployment occurred.

## Next delivery stages

1. Capability discovery and gap analysis.
2. Sandbox and verification infrastructure.
3. Dynamic generation of agents, skills, tools and workflows.
4. Creator and Developer capabilities beyond the current shared workspace.
5. Research, Analyst, Operator and Learning agents.
6. Automatic agent teams and persistent background tasks.
7. Private/shared capability publication, versioning and rollback.
8. Separately approved repository, commit, pull-request and deployment actions.

No production credentials or secrets belong in the repository or client bundle.
