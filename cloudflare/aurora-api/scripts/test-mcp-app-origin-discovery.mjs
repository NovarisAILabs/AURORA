import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const [mcp,index,component,policy] = await Promise.all([
  readFile(new URL("../src/mcp.ts",import.meta.url),"utf8"),
  readFile(new URL("../src/index.ts",import.meta.url),"utf8"),
  readFile(new URL("../../../src/components/AuroraMcpOriginManager.jsx",import.meta.url),"utf8"),
  readFile(new URL("../../../src/core/aurora-mcp-app-origins.js",import.meta.url),"utf8")
]);
assert.match(mcp,/export async function discoverMcpAppOrigins/);
assert.ok(mcp.includes("tools/list"));
assert.ok(mcp.includes("resources/list"));
assert.match(mcp,/MCP UI metadata/);
assert.match(mcp,/requiresApproval: true/);
assert.ok(mcp.includes('url.protocol !== "https:"'));
assert.ok(index.includes("/api/mcp/app-origins"));
assert.match(component,/Approve this origin/);
assert.match(component,/Revoke/);
assert.match(policy,/approveAuroraMcpOrigin/);
assert.match(policy,/revokeAuroraMcpOrigin/);
assert.match(policy,/aurora-mcp-origins-updated/);
const [chat,ui,manager,app] = await Promise.all([
  readFile(new URL("../src/chat.ts",import.meta.url),"utf8"),
  readFile(new URL("../../../src/components/AuroraGenerativeUI.jsx",import.meta.url),"utf8"),
  readFile(new URL("../../../src/components/AuroraMcpOriginManager.jsx",import.meta.url),"utf8"),
  readFile(new URL("../../../src/App.jsx",import.meta.url),"utf8")
]);
assert.match(mcp,/export async function discoverMcpApps/);
assert.ok(mcp.includes("resources/read"));
assert.match(mcp,/export async function readMcpAppResource/);
assert.match(mcp,/export async function callMcpAppTool/);
assert.ok(mcp.includes("ui.resourceUri"));
assert.ok(index.includes("/api/mcp/apps"));
assert.ok(index.includes("/api/mcp/app-resource"));
assert.ok(index.includes("/api/mcp/app-tool-call"));
assert.ok(ui.includes("ui/initialize"));
assert.ok(ui.includes("ui/notifications/initialized"));
assert.ok(ui.includes("ui/notifications/tool-input"));
assert.ok(ui.includes("ui/notifications/tool-result"));
assert.ok(ui.includes("window.confirm"));
assert.match(ui,/sandbox="allow-scripts"/);
assert.match(ui,/withMcpAppCsp/);
assert.match(manager,/Discover MCP Apps/);
assert.match(manager,/AuroraMcpAppCard/);
assert.match(chat,/resourceUri beginning ui:/);
assert.ok(app.includes("accessToken={authVerified"));

console.log("AURORA MCP app-origin discovery and approval contracts passed.");
