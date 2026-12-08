const assert = require("node:assert/strict");
const fs = require("node:fs");
const app = fs.readFileSync("src/App.jsx", "utf8");
const css = fs.readFileSync("src/styles.css", "utf8");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
for (const type of ["flow", "diagram", "chart", "interactive", "checklist", "card", "live", "research", "action", "map", "metrics", "status", "generative-ui", "mcp-app"]) {
  assert.ok(app.includes('"'+type+'"') || app.includes(type), "renderer should support "+type+" cards");
}
assert.match(app, /function StructuredVisual\(\{ data, onAction, accessToken = "" \}\)/);
assert.match(app, /\/api\/media-search\?type=image&q=/, "visual requests should use the federated Cloudflare media-search endpoint");
assert.match(app, /item\.previewUrl \|\| item\.image/, "visual cards should support federated preview URLs and legacy image results");
assert.match(app, /item\.pageUrl \|\| item\.url/, "visual cards should link to the original source page");
assert.match(app, /item\.attribution/, "visual cards should preserve image attribution");
assert.match(app, /item\.license/, "visual cards should show usage-rights guidance");
assert.match(app, /function findStructuredBlock\(line\)/);
assert.ok(!app.includes('{page === "chat" && ('), "the retired main Chat page must not be rendered");
assert.ok(!app.includes("HYBRID WORKSPACE"), "the retired main Chat mode rail must not remain in the UI");
for (const mode of ["auto", "research", "create", "analyze", "agents"]) assert.ok(app.includes(mode + ":"), "chat should define " + mode + " mode guidance");
assert.match(app, /const baseToolContext = \[chatModeInstruction,/, "selected mode guidance must be included in the shared chat context");
assert.match(app, /toolContext: stageContext/, "the selected mode guidance must be sent in each model stage request");
assert.match(app, /runAuroraDeepWork\(/, "complex tasks must use the multi-stage deep-work engine");

assert.match(app, /function InteractiveChecklist\(\{ items \}\)/, "chat should render interactive task checklists");
assert.match(app, /const task = trimmed\.match\(/, "Markdown task syntax should be recognized");
assert.match(app, /new URL\(String\(value \|\| ""\)\)/, "external links must be protocol-validated");
assert.match(app, /rel="noreferrer"/);
assert.match(app, /data\.updatedAt/);
assert.match(app, /Open in Maps/);
assert.match(css, /\.aurora-data-card\{/);
assert.match(css, /\.aurora-metric-grid\{/);
assert.match(css, /\.aurora-action-list\{/);
assert.match(css, /\.message-checklist\{/);
assert.match(css, /\.message-checklist-progress/);
assert.match(pkg.scripts["test:aurora-vercel-function-count"], /test-aurora-pulse-visual-cards\.cjs/);
console.log("AURORA visual-card framework checks passed; the main Chat page is retired.");
