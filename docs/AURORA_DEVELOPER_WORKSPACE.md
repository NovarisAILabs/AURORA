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


## Stage 3 — Capability discovery and gap analysis

- Every actionable chat request can be checked against the live Action Engine capability catalogue before the model answers.
- Discovery considers registered capabilities plus existing agents, workflows, installed extensions and connected MCP server manifests.
- Results distinguish reuse, composition, missing capability and ordinary model-only requests.
- Low- and medium-risk missing capability requests automatically create a declarative sandbox blueprint.
- High- and critical-risk requests are not auto-generated; they require a reviewed scope before a draft is created.
- Gap analysis lists likely missing adapters such as a trusted developer/build service, messaging provider, calendar connector, payment integration or media adapter.
- Discovery never fabricates a registered adapter, never grants permissions and never treats an agent profile as proof of execution.
- The chat model receives a bounded discovery summary and must describe a sandbox blueprint as a proposal, not as a completed feature.
- A Capabilities tab in the Agent workspace exposes discovery, reusable resource matches, sandbox drafts and test receipts.

## Stage 4 — Sandbox and verification infrastructure

- Generated capability drafts use a strict declarative format: identity, purpose, risk, allowlisted registered capability references, bounded JSON inputs and missing integration requirements.
- Drafts reject source code, executable functions, JavaScript payloads and unknown capability IDs.
- Sandbox records explicitly declare `sandboxOnly`, `executesCode:false`, `networkAccess:false`, no permission grants and no production publication.
- Contract tests inspect registered capability availability and validate sample inputs through the Action Engine's read-only validation method.
- Contract tests never invoke capability executors, never access external services and never make device changes.
- Verification receipts record each check, status, timestamp and explicit `executed:false` / `sideEffects:false` evidence.
- Only passing drafts can be published, and publication is restricted to AURORA's local sandbox catalogue after explicit user approval.
- Missing adapters or incomplete inputs block verification; they are not marked as passing.
- Actual production capability adapters remain separately implemented, reviewed, permissioned and verified through the shared Action Engine.

### Stage 3–4 acceptance

Run `npm run test:aurora-capability-stages-3-4` for gap analysis, reuse matching, risk gating, code rejection, sandbox contract verification and non-production publication checks. The dedicated GitHub Actions workflow also runs the Vite production build.

### Deliberate boundary

AURORA does not download and execute generated code, install arbitrary packages, or silently grant a new tool access to accounts/devices. If a requested feature needs a genuinely new adapter, AURORA creates a clear proposal and identifies the missing trusted integration. The feature becomes executable only after that adapter is implemented and registered through the normal permission and verification system.
