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
console.log("AURORA MCP app-origin discovery and approval contracts passed.");
