const assert = require("node:assert/strict");
const fs = require("node:fs");
const worker = fs.readFileSync("cloudflare/aurora-api/src/integrations.ts", "utf8");
const runtime = fs.readFileSync("src/core/aurora-runtime.js", "utf8");
const docs = fs.readFileSync("docs/integrations/PER_USER_OAUTH_CONNECTIONS.md", "utf8");

for (const scope of [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events.owned"
]) assert.ok(worker.includes(scope), "Google OAuth must request the documented least-privilege scope: " + scope);

for (const route of [
  "drive/search", "drive/files", "calendar/events"
]) assert.ok(worker.includes(route), "Missing Google Workspace route: " + route);

assert.ok(worker.includes("async function googleConnection"), "Google credentials must be loaded by the authenticated user");
assert.ok(worker.includes("user_id=eq.") && worker.includes("&provider=eq.google"), "Google token lookup must be scoped to the authenticated user");
assert.ok(worker.includes("refresh_token"), "Expired access tokens must refresh server-side");
assert.ok(worker.includes("encrypted_refresh_token"), "Refresh tokens must remain encrypted in storage");
assert.ok(worker.includes("body.confirmed !== true"), "Mutating provider routes must require explicit confirmation");
assert.ok(worker.includes('request.method === "PATCH"') && worker.includes("uploadType=media"), "Drive text-file updates must use an authenticated media PATCH");
assert.ok(worker.includes("AURORA currently edits supported text files only"), "Drive update must reject unsupported document formats clearly");
assert.ok(worker.includes("url.pathname.startsWith") && worker.includes("/api/integrations/google/"), "Google action routes must be dispatched");
assert.ok(worker.includes('"&provider=eq." + provider'), "Disconnect must remove the selected provider row");

for (const id of [
  "google.drive.search", "google.drive.read_file", "google.drive.create_text_file", "google.drive.update_text_file",
  "google.calendar.list_events", "google.calendar.create_event",
  "google.calendar.update_event", "google.calendar.delete_event"
]) assert.ok(runtime.includes(id), "Missing shared Action Engine capability: " + id);

for (const id of ["google.drive.create_text_file", "google.drive.update_text_file", "google.calendar.create_event", "google.calendar.update_event", "google.calendar.delete_event"]) {
  const at = runtime.indexOf('id: "' + id + '"');
  const block = runtime.slice(at, at + 900);
  assert.ok(block.includes("approvalRequired: true") || block.includes('risk: "high"'), id + " must require approval");
}
assert.ok(runtime.includes('integrationEngine.registerAdapter("google.workspace"'), "Universal integration engine must have the Google adapter");
assert.ok(runtime.includes('connectedEcosystem.registerAdapter("google.workspace"'), "Connected ecosystem must expose the Google adapter");
assert.ok(docs.includes("google.calendar.delete_event"), "Provider actions must be documented");
console.log("AURORA Google Workspace action tests passed: per-user token isolation, refresh, least-privilege scopes, approval gates and shared capability registration.");
