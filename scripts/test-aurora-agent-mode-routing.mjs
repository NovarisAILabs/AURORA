import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { selectAuroraAgentsForMode } from "../src/core/aurora-agent-mode-router.js";

const all = ["research","developer","planner","browser","memory","device","school","automation","writing","knowledge","productivity","security"];
assert.deepEqual(selectAuroraAgentsForMode("Research the latest battery technology", all), ["research","knowledge","planner"]);
assert.deepEqual(selectAuroraAgentsForMode("Help me revise biology and make a quiz", all), ["school","knowledge","planner"]);
assert.deepEqual(selectAuroraAgentsForMode("Create a weekly reminder workflow", all), ["automation","productivity","planner"]);
assert.deepEqual(selectAuroraAgentsForMode("Draft a project proposal", all), ["writing","knowledge","planner"]);
assert.deepEqual(selectAuroraAgentsForMode("Build a mobile app and review its risks", all), ["planner","security","writing"]);
assert.deepEqual(selectAuroraAgentsForMode("Research this", ["planner","knowledge"]), ["knowledge","planner"]);
assert.deepEqual(selectAuroraAgentsForMode("   ", all), []);
assert.deepEqual(selectAuroraAgentsForMode("General question", ["memory","writing"]), ["memory","writing"]);

const app = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
assert.match(app, /selectAuroraAgentsForMode/, "Agents mode must use the deterministic agent selector");
assert.match(app, /agentOrchestrator\.collaborate/, "Agents mode must invoke the shared multi-agent orchestrator");
assert.match(app, /AGENT TEAM COLLABORATION RECEIPT/, "Agent results must be passed into the model context");
assert.match(app, /agentCollaboration = collaboration/, "The actual specialist team result must be attached to the assistant message");
assert.match(app, /<AgentCollaborationReceipt collaboration=\{message\.agentCollaboration\}/, "Each Agents-mode answer must visibly render its collaboration receipt");
assert.match(app, /Specialist team/, "The collaboration receipt must identify the specialist team");
assert.match(app, /message\.routing && <div className="aurora-routing-receipt"/, "Chat must render the API routing receipt");
assert.match(app, /message\.routing\.attemptedProviders\.map/, "Chat must show the actual provider fallback attempts");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
assert.match(styles, /\.aurora-routing-receipt/, "Routing receipts must have a responsive visual treatment");
assert.match(styles, /\.aurora-agent-collaboration/, "Specialist collaboration receipts must have a visible card treatment");
console.log("AURORA Agents orchestration and provider routing receipt contracts passed.");
