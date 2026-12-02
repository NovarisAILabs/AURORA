import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  inferArtifactRequest,
  isArtifactPreviewIntent,
  buildArtifactFromReply,
  normaliseFiles,
  safeArtifactPath,
  artifactFileContext,
  inspectArtifactHosting
} from "../src/core/aurora-artifact-engine.js";

assert.equal(isArtifactPreviewIntent("I need the preview of the actual app"), true);
assert.equal(isArtifactPreviewIntent("Show me the live canvas"), true);
assert.equal(isArtifactPreviewIntent("Create a new student management app"), false);
assert.equal(isArtifactPreviewIntent("Add attendance reports to the app"), false);
assert.equal(inferArtifactRequest("Build me a website for a school").kind, "web_app");
assert.equal(inferArtifactRequest("Create a broker web app").kind, "web_app");
assert.equal(inferArtifactRequest("Design a responsive dashboard for my project").kind, "web_app");
assert.equal(inferArtifactRequest("Prepare detailed study notes on cell biology").kind, "document");
assert.equal(inferArtifactRequest("Create a budget tracker spreadsheet").kind, "spreadsheet");
assert.equal(inferArtifactRequest("Explain what photosynthesis means"), null);
assert.equal(inferArtifactRequest("Create a report about water pollution").kind, "document");
assert.equal(inferArtifactRequest("Make an Excel spreadsheet for expenses").kind, "spreadsheet");
assert.equal(inferArtifactRequest("Create a PowerPoint presentation about cells").kind, "presentation");
assert.equal(inferArtifactRequest("Create a bar chart of monthly sales").kind, "chart");
assert.equal(inferArtifactRequest("Write a Python script to sort names").kind, "code");
const readiness = inspectArtifactHosting({ integrationCatalog: () => [{ id:"cloudflare", status:"adapter_needed" }, { id:"github", status:"adapter_needed" }] });
assert.equal(readiness.canPublish, false);
assert.equal(readiness.cloudflare.status, "adapter_needed");

assert.throws(() => safeArtifactPath("../secret.txt"), /unsafe file path/i);
assert.throws(() => safeArtifactPath("src/../../secret.txt"), /unsafe file path/i);
assert.throws(() => normaliseFiles([{ path:"index.html", content:"a" }, { path:"INDEX.HTML", content:"b" }]), /duplicate/i);
assert.throws(() => normaliseFiles([{ path:"large.txt", content:"x".repeat(300001) }]), /too large/i);

const generated = buildArtifactFromReply(
  "Build a website for a school",
  "Here is the project:\n<aurora-artifact>{\"kind\":\"web_app\",\"title\":\"School Portal\",\"files\":[{\"path\":\"index.html\",\"content\":\"<!doctype html><html><head></head><body><h1>School Portal</h1></body></html>\"},{\"path\":\"styles.css\",\"content\":\"body{font-family:system-ui}\"}]}</aurora-artifact>"
);
const legacyEnvelope = buildArtifactFromReply(
  "Create a pet shop app with multiple pages",
  "<aurora-artifact><kind>web-app</kind><title>Pet Shop</title><files><file><path>index.html</path><content><![CDATA[<!doctype html><html><head></head><body><h1>Pet shop</h1></body></html>]]></content></file><file><path>app.js</path><content><![CDATA[const pets = [];]]></content></file></files></aurora-artifact>"
);
assert.equal(legacyEnvelope.title, "Pet Shop");
assert.equal(legacyEnvelope.files.length, 2);
assert.match(legacyEnvelope.files[0].content, /<h1>Pet shop<\/h1>/);
assert.equal(generated.title, "School Portal");
assert.equal(generated.files.length, 2);
assert.equal(generated.previewable, true);
assert.match(artifactFileContext(generated.files), /PROJECT FILE INDEX/);
assert.match(artifactFileContext(generated.files), /FILE: index\.html/);
const unclassifiedArtifact = buildArtifactFromReply("Please turn this work into a polished deliverable", "<aurora-artifact>{\"kind\":\"document\",\"title\":\"Universal reply\",\"files\":[{\"path\":\"document.md\",\"content\":\"# Ready\"}]}</aurora-artifact>");
assert.equal(unclassifiedArtifact.title, "Universal reply");
assert.equal(buildArtifactFromReply("What is a cell?", "A cell is the basic unit of life."), null);
assert.match(artifactFileContext([{path:"src/main.jsx",content:"main"},{path:"package.json",content:"manifest"},{path:"z-last.txt",content:"last"}], 2000), /FILE: package\.json/);

const base = { kind:"code_project", title:"Imported", files:[{path:"index.html",content:"old"},{path:"app.js",content:"old"}] };
const revised = buildArtifactFromReply(
  "Change the project",
  "<aurora-artifact>{\"kind\":\"code_project\",\"title\":\"Imported\",\"files\":[{\"path\":\"app.js\",\"content\":\"new\"}]}</aurora-artifact>",
  base
);
assert.equal(revised.files.find(file => file.path === "index.html").content, "old");
assert.equal(revised.files.find(file => file.path === "app.js").content, "new");
assert.equal(revised.revisions.length, 1);
assert.equal(revised.revisions[0].files.find(file => file.path === "app.js").content, "old");


const workspaceSource = await readFile(new URL("../src/components/AuroraArtifactWorkspace.jsx", import.meta.url), "utf8");
assert.match(workspaceSource, /const storageShim =/);
assert.match(workspaceSource, /Object\.defineProperty\(window,'localStorage'/);
assert.match(workspaceSource, /Object\.defineProperty\(window,'sessionStorage'/);
assert.match(workspaceSource, /storageShim \+ css \+ "<\/head>"/);
assert.match(workspaceSource, /sandbox="allow-scripts"/);
assert.doesNotMatch(workspaceSource, /sandbox="allow-scripts allow-same-origin"/);
assert.match(workspaceSource, /AURORA_PREVIEW_RUNTIME/);
assert.match(workspaceSource, /Unhandled promise rejection/);
assert.match(workspaceSource, /repairAttemptsRef\.current >= 2/);
assert.match(workspaceSource, /AURORA detected a preview problem/);
assert.match(workspaceSource, /Repair with AURORA/);
assert.match(workspaceSource, /empty:!text&&!elements/);
assert.match(workspaceSource, /weakApp:!!appExpected&&!interactive/);
assert.match(workspaceSource, /healthy:!hadError/);
assert.match(workspaceSource, /kind: "incomplete-app"/);
const appSource = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
assert.ok(!appSource.includes('{page === "chat" && ('), "the retired Chat page must not mount the chat-owned artifact preview");
assert.doesNotMatch(appSource, /SELF-HEALING CANVAS REPAIR/, "the removed chat page must not retain its repair callback");


console.log("AURORA artifact engine tests passed.");
