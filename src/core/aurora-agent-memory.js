/**
 * Stage 3 — scoped agent memory.
 * Composes the existing local-first AURORA memory and consent-aware sync.
 * Every read/write is bounded to an explicit scope + owner; cloud sync is opt-in per record.
 */
const SCOPES = Object.freeze(["user", "conversation", "project", "agent", "shared_knowledge", "task", "document"]);
const SAFE_OWNER = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,24}$/;
function createAuroraAgentMemory({ memory, memorySync = null } = {}) {
  if (!memory || typeof memory.remember !== "function" || typeof memory.search !== "function" ||
      typeof memory.list !== "function" || typeof memory.forget !== "function") {
    throw new TypeError("Agent memory requires the existing AURORA memory service.");
  }
  function identity(scope, ownerId) {
    const selected = String(scope || "");
    if (!SCOPES.includes(selected)) throw new Error("Unsupported memory scope.");
    const owner = String(ownerId || (selected === "user" ? "user" : selected === "shared_knowledge" ? "shared" : ""));
    if (!SAFE_OWNER.test(owner)) throw new Error("A valid owner ID is required for this memory scope.");
    if (selected === "user" && owner !== "user") throw new Error("User memory must use the user owner.");
    if (selected === "shared_knowledge" && owner !== "shared") throw new Error("Shared knowledge must use the shared owner.");
    return { scope: selected, ownerId: owner, tag: "scope:" + selected, ownerTag: "owner:" + owner };
  }
  function matches(record, key) {
    const tags = Array.isArray(record?.tags) ? record.tags : [];
    return record?.source === "agent_memory" &&
      tags.includes(key.tag) && tags.includes(key.ownerTag);
  }
  function save(input = {}) {
    if (input.approved !== true) throw Object.assign(new Error("Explicit approval is required to save agent memory."), { code: "APPROVAL_REQUIRED" });
    const key = identity(input.scope, input.ownerId);
    const content = String(input.content || "").trim();
    if (!content) throw new Error("Memory content cannot be empty.");
    const tags = [...new Set([...(Array.isArray(input.tags) ? input.tags.slice(0, 9) : []), key.tag, key.ownerTag, "agent-memory"])]
      .map(tag => String(tag).toLowerCase().replace(/[^a-z0-9_.:-]/g, "-").slice(0, 32)).slice(0, 12);
    return memory.remember({ id: input.id, kind: input.kind || "agent_context",
      title: input.title || "AURORA agent context", content, tags,
      source: "agent_memory" });
  }
  function search(query, options = {}) {
    const key = identity(options.scope, options.ownerId);
    const limit = Math.max(1, Math.min(30, Number(options.limit) || 10));
    return memory.search(query, { limit: 50 }).filter(record => matches(record, key)).slice(0, limit);
  }
  function list(options = {}) {
    const key = identity(options.scope, options.ownerId);
    return memory.list().filter(record => matches(record, key));
  }
  function forget(id, options = {}) {
    const key = identity(options.scope, options.ownerId);
    const record = memory.list().find(item => item.id === String(id));
    if (!record || !matches(record, key)) return false;
    return memory.forget(record.id);
  }
  async function sync(id, options = {}) {
    if (options.approved !== true) throw Object.assign(new Error("Explicit approval is required before syncing this memory record."), { code: "APPROVAL_REQUIRED" });
    if (!memorySync || typeof memorySync.syncOne !== "function") return { synced: false, reason: "Cloud memory sync is not configured." };
    const key = identity(options.scope, options.ownerId);
    const record = memory.list().find(item => item.id === String(id));
    if (!record || !matches(record, key)) return { synced: false, reason: "Memory record was not found in the selected scope." };
    return memorySync.syncOne(record.id);
  }
  return Object.freeze({ scopes: SCOPES, save, search, list, forget, sync });
}
export { SCOPES as AURORA_MEMORY_SCOPES, createAuroraAgentMemory };
