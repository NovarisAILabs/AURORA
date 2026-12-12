import assert from "node:assert/strict";
import { createAuroraChatId, createFreshAuroraChatState, loadAuroraChatState, saveAuroraChatState } from "../src/core/aurora-chat-conversations.js";

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}
const storage = new MemoryStorage();
const key = "aurora-chat-conversations:v1:user-a";
const legacyKey = "aurora-chat-messages:user-a";
const legacyMessages = [
  { id: "u1", role: "user", content: "Why does the sky look blue?" },
  { id: "a1", role: "assistant", content: "Because air molecules scatter shorter blue wavelengths more strongly." }
];
storage.setItem(legacyKey, JSON.stringify(legacyMessages));
const migrated = loadAuroraChatState(storage, key, legacyKey);
assert.equal(migrated.conversations.length, 1);
assert.equal(migrated.conversations[0].messages.length, 2);
assert.match(migrated.conversations[0].title, /Why does the sky look blue/);
assert.equal(saveAuroraChatState(storage, key, migrated), true);

const secondId = createAuroraChatId();
const second = { id: secondId, title: "New chat", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), messages: [] };
const multi = { version: 1, activeConversationId: secondId, conversations: [second, ...migrated.conversations] };
assert.equal(saveAuroraChatState(storage, key, multi), true);
const restored = loadAuroraChatState(storage, key);
assert.equal(restored.activeConversationId, secondId);
assert.equal(restored.conversations.length, 2);
assert.equal(restored.conversations.find(item => item.id === migrated.activeConversationId).messages[0].content, "Why does the sky look blue?");
assert.equal(restored.conversations.find(item => item.id === secondId).messages.length, 0);

const freshSession = createFreshAuroraChatState(storage, key);
assert.notEqual(freshSession.activeConversationId, secondId);
assert.equal(freshSession.conversations[0].id, freshSession.activeConversationId);
assert.equal(freshSession.conversations[0].messages.length, 0);
assert.equal(freshSession.conversations.some(item => item.id === migrated.activeConversationId && item.messages.length === 2), true);
assert.equal(freshSession.conversations.some(item => item.id === secondId), true);

const invalid = { version: 1, activeConversationId: "missing", conversations: [{ id: "valid", title: "Saved", messages: [{ role: "system", content: "hidden" }, { role: "user", content: "Hello" }] }] };
storage.setItem(key, JSON.stringify(invalid));
const recovered = loadAuroraChatState(storage, key);
assert.equal(recovered.activeConversationId, "valid");
assert.equal(recovered.conversations[0].messages.length, 1);
assert.equal(recovered.conversations[0].messages[0].role, "user");

const isolatedStorage = new MemoryStorage();
assert.equal(loadAuroraChatState(isolatedStorage, "user-b").conversations[0].messages.length, 0);
const firstLaunch = createFreshAuroraChatState(isolatedStorage, "user-b");
assert.equal(firstLaunch.conversations.length, 1, "first launch must not preserve the synthetic empty placeholder");
assert.equal(firstLaunch.conversations[0].id, firstLaunch.activeConversationId);
console.log("AURORA multi-conversation persistence contracts passed.");
