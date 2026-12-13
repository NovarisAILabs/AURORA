import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAuroraSelfKnowledgeContext } from "../src/core/aurora-self-knowledge.mjs";

const runtime = {
  capabilities: () => [{ id: "task.create", label: "Create task", category: "productivity", description: "Save a task locally." }],
  agents: { list: () => [{ id: "researcher", name: "Researcher" }] },
  workflows: { list: () => [{ id: "study", title: "Study workflow" }] },
  plugins: { list: () => [] },
  integrationCatalog: { list: () => [{ id: "calendar", name: "Calendar", availability: "disconnected" }] }
};
const context = buildAuroraSelfKnowledgeContext(runtime);
assert.match(context, /Product name: AURORA/);
assert.match(context, /PERSONAL INTELLIGENCE/);
assert.match(context, /never invent an expansion/);
assert.match(context, /Novaris AI Labs/);
assert.match(context, /Tools \/ Explore/);\nassert.match(context, /"id":"maps","label":"Maps","available":true/);
assert.match(context, /task.create/);
assert.match(context, /Researcher/);
assert.match(context, /disconnected/);
assert.match(context, /Never invent Home, Calendar, Tasks, Ask Aurora/);
assert.doesNotMatch(context, /Calendar.*available/);
const empty = buildAuroraSelfKnowledgeContext({});
assert.match(empty, /Live registered capabilities: \[\]/);
assert.match(empty, /If a registry is empty/);
console.log("AURORA self-knowledge identity and live-registry tests passed.");

const appSource = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
assert.match(appSource, /topbar-menu-toggle/);
assert.match(appSource, /AuroraNavigationDrawer/);
assert.match(appSource, /aurora-chat-tools-icon/);
assert.match(appSource, /aurora:navigate/);\nassert.match(appSource, /"home","maps","profile"/);
assert.match(appSource, /const taskCommand/);
assert.match(appSource, /const noteCommand/);
const workerSource = readFileSync(new URL("../cloudflare/aurora-api/src/chat.ts", import.meta.url), "utf8");
assert.match(workerSource, /AURORA SELF-AWARENESS/);
assert.match(workerSource, /Novaris AI Labs/);
console.log("AURORA chat identity, navigation and in-chat action wiring tests passed.");
