import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const registry = await readFile(new URL("../src/capability-registry.ts", import.meta.url), "utf8");
const chat = await readFile(new URL("../src/chat.ts", import.meta.url), "utf8");
assert.match(registry, /id: "web_research"[\s\S]{0,220}executor: "handleResearch"/, "web research must have a concrete registered executor");
assert.match(registry, /id: "weather_current"[\s\S]{0,220}executor: "handleWeather"/, "weather must have a concrete registered executor");
assert.match(registry, /export async function executeChatCapabilities/, "chat capability dispatcher must be exported");
assert.match(registry, /if \(WEATHER_INTENT\.test\(value\)\) return executeWeather/, "weather intent must dispatch to its executor");
assert.match(registry, /if \(shouldSearchWeb\(value, conversationContext\)\) return executeResearch/, "research intent must dispatch to its executor");
assert.match(registry, /status: "needs_input", executed: false/, "missing weather location must not be reported as executed");
assert.match(registry, /status: "executed", executed: true/, "successful executors must explicitly report execution");
assert.match(chat, /executeChatCapabilities\(env,query,conversationContext\)/, "chat must invoke the registered capability dispatcher");
assert.match(chat, /status==='executed'/, "chat must gate successful capability claims on executor status");
assert.match(chat, /getChatCapabilityRegistry\(\)/, "chat must include the server-side registry");
console.log("AURORA chat capability executor contracts passed.");
