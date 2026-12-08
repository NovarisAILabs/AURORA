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
assert.match(mcp,/resources\\/read/);
assert.match(mcp,/export async function readMcpAppResource/);
assert.match(mcp,/export async function callMcpAppTool/);
assert.match(mcp,/ui\\.resourceUri/);
assert.match(index,/\\/api\\/mcp\\/apps/);
assert.match(index,/\\/api\\/mcp\\/app-resource/);
assert.match(index,/\\/api\\/mcp\\/app-tool-call/);
assert.match(ui,/ui\\/initialize/);
assert.match(ui,/ui\\/notifications\\/initialized/);
assert.match(ui,/ui\\/notifications\\/tool-input/);
assert.match(ui,/ui\\/notifications\\/tool-result/);
assert.match(ui,/window\\.confirm/);
assert.match(ui,/sandbox="allow-scripts"/);
assert.match(ui,/withMcpAppCsp/);
assert.match(manager,/Discover MCP Apps/);
assert.match(manager,/AuroraMcpAppCard/);
assert.match(chat,/resourceUri beginning ui:/);
assert.match(app,/accessToken=\\{authVerified/);

console.log("AURORA MCP app-origin discovery and approval contracts passed.");
