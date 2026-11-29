import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createAuroraWorkspaceStore } from "../src/core/aurora-workspace-store.js";
import { createAuroraAgentRegistry } from "../src/core/aurora-agent-registry.js";

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

let clock = 1_800_000_000_000;
const storage = new MemoryStorage();
const now = () => clock++;
const first = createAuroraWorkspaceStore({ storage, now });
first.setOwner("user-a");
const initial = first.getActiveProject();
assert.equal(initial.name, "My AURORA Project");
assert.ok(initial.files.some(file => file.path === "README.md"));
assert.ok(initial.files.some(file => file.path === "index.html"));

const project = first.createProject({ name: "Science Learning App", description: "Interactive learning project" });
assert.equal(first.getActiveProject().id, project.id);
const file = first.createFile(project.id, "src/app.js", "export const app = 'AURORA';");
assert.equal(file.language, "javascript");
first.updateFile(project.id, file.id, "export const app = 'AURORA 2';");
const afterSave = first.getProject(project.id);
assert.equal(afterSave.files.find(item => item.id === file.id).content, "export const app = 'AURORA 2';");
assert.equal(afterSave.history.length, 1);
first.restoreRevision(project.id, afterSave.history[0].id);
assert.equal(first.getProject(project.id).files.find(item => item.id === file.id).content, "export const app = 'AURORA';");

assert.throws(() => first.createFile(project.id, "../outside.txt"), /valid project-relative/);
assert.throws(() => first.createFile(project.id, "src/app.js"), /already exists/);
assert.throws(() => first.updateFile(project.id, file.id, "x".repeat(300001)), /too large/);

const second = createAuroraWorkspaceStore({ storage, now });
second.setOwner("user-b");
assert.notEqual(second.getActiveProject().id, project.id, "Workspace projects must be isolated between accounts");
second.setOwner("user-a");
assert.equal(second.getActiveProject().id, project.id);
assert.equal(second.getProject(project.id).files.find(item => item.id === file.id).content, "export const app = 'AURORA';");

let notified = false;
const unsubscribe = second.subscribe(() => { notified = true; });
second.addActivity(project.id, "Workspace store subscription verified.", "test");
assert.equal(notified, true);
unsubscribe();

const runtimeSource = readFileSync(new URL("../src/core/aurora-runtime.js", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const developerSource = readFileSync(new URL("../src/components/DeveloperWorkspace.jsx", import.meta.url), "utf8");
const workspaceSource = readFileSync(new URL("../src/components/AuroraWorkspace.jsx", import.meta.url), "utf8");
assert.ok(runtimeSource.includes("createAuroraWorkspaceStore"));
assert.ok(runtimeSource.includes("workspace: workspaceStore"));
assert.ok(appSource.includes('import AuroraWorkspace from "./components/AuroraWorkspace.jsx"'));
assert.ok(appSource.includes("setWorkspaceOpen"));
assert.ok(appSource.includes("workspace.setOwner(authSession"));
assert.ok(appSource.includes("Shared workspace"));
assert.ok(developerSource.includes('AuroraWorkspace embedded initialPanel="editor"'));
assert.ok(workspaceSource.includes('aria-label="AURORA shared workspace"'));
assert.ok(workspaceSource.includes('sandbox=""'));
const agentRegistry = createAuroraAgentRegistry({ storage: new MemoryStorage(), workspace: second, now });
let agentWorkspace = null;
agentRegistry.registerExecutor("developer", async (_request, context) => {
  agentWorkspace = context.workspace;
  return { activeProject: context.workspace.getActiveProject().name };
});
const agentResult = await agentRegistry.run("developer", "Inspect the active project.");
assert.equal(agentResult.status, "completed");
assert.equal(agentResult.result.activeProject, "Science Learning App");
assert.equal(typeof agentWorkspace.listProjects, "function");
assert.equal(typeof agentWorkspace.getProject, "function");
assert.equal(agentWorkspace.createFile, undefined, "Agents receive read-only workspace access by default");
let specialistWorkspace = null;
const specialistRegistry = createAuroraAgentRegistry({
  storage: new MemoryStorage(),
  workspace: second,
  specialists: { coordinate: async (_request, context) => { specialistWorkspace = context.workspace; return { status: "completed" }; } },
  now
});
await specialistRegistry.run("research", "Research the active project.");
assert.equal(typeof specialistWorkspace.getActiveProject, "function");
assert.equal(specialistWorkspace.updateFile, undefined, "Specialists also receive read-only workspace access by default");


console.log("AURORA shared workspace store contracts passed.");
