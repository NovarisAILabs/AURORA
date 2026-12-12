const VERSION = 1;
const MAX_CONVERSATIONS = 60;
const MAX_MESSAGES = 80;
const MAX_MESSAGE_CHARS = 120000;

function makeId(now = Date.now) {
  return "chat-" + Number(now()).toString(36) + "-" + Math.random().toString(36).slice(2, 9);
}
function cleanMessage(item) {
  if (!item || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string") return null;
  const { artifact, pending, ...safe } = item;
  return { ...safe, content: safe.content.slice(0, MAX_MESSAGE_CHARS) };
}
function cleanConversation(item) {
  if (!item || typeof item.id !== "string" || !item.id) return null;
  const messages = Array.isArray(item.messages) ? item.messages.map(cleanMessage).filter(Boolean).slice(-MAX_MESSAGES) : [];
  return {
    id: item.id.slice(0, 100),
    title: String(item.title || "New chat").slice(0, 90),
    createdAt: String(item.createdAt || new Date().toISOString()),
    updatedAt: String(item.updatedAt || item.createdAt || new Date().toISOString()),
    messages
  };
}
function titleFromMessages(messages) {
  const first = (messages || []).find(item => item?.role === "user" && typeof item.content === "string");
  if (!first) return "New chat";
  const title = first.content.replace(/\s+/g, " ").trim();
  return title.length > 58 ? title.slice(0, 55) + "…" : title || "New chat";
}
function createAuroraChatId() { return makeId(); }

function loadAuroraChatState(storage, key, legacyKey = "") {
  const timestamp = new Date().toISOString();
  let saved = null;
  try {
    const raw = storage?.getItem(key) || (legacyKey ? storage?.getItem(legacyKey) : null);
    saved = JSON.parse(raw || "null");
  } catch {}
  if (saved?.version === VERSION && Array.isArray(saved.conversations)) {
    const conversations = saved.conversations.map(cleanConversation).filter(Boolean).slice(0, MAX_CONVERSATIONS);
    const active = conversations.some(item => item.id === saved.activeConversationId)
      ? saved.activeConversationId : conversations[0]?.id;
    if (active) return { version: VERSION, activeConversationId: active, conversations };
  }
  // One-time migration from the former single-thread message array.
  if (Array.isArray(saved)) {
    const messages = saved.map(cleanMessage).filter(Boolean).slice(-MAX_MESSAGES);
    if (messages.length) {
      const id = makeId();
      const conversation = { id, title: titleFromMessages(messages), createdAt: timestamp, updatedAt: timestamp, messages };
      return { version: VERSION, activeConversationId: id, conversations: [conversation] };
    }
  }
  const id = makeId();
  return { version: VERSION, activeConversationId: id, conversations: [{ id, title: "New chat", createdAt: timestamp, updatedAt: timestamp, messages: [] }] };
}
function createFreshAuroraChatState(storage, key, legacyKey = "") {
  const restored = loadAuroraChatState(storage, key, legacyKey);
  let hasSavedConversationState = false;
  try {
    const saved = JSON.parse(storage?.getItem(key) || "null");
    hasSavedConversationState = saved?.version === VERSION && Array.isArray(saved.conversations);
    if (!hasSavedConversationState && legacyKey) {
      const legacy = JSON.parse(storage?.getItem(legacyKey) || "null");
      hasSavedConversationState = Array.isArray(legacy) && legacy.some(item => cleanMessage(item));
    }
  } catch {}
  const previous = hasSavedConversationState ? restored.conversations : [];
  const id = createAuroraChatId();
  const timestamp = new Date().toISOString();
  const fresh = { id, title: "New chat", createdAt: timestamp, updatedAt: timestamp, messages: [] };
  return {
    version: VERSION,
    activeConversationId: id,
    conversations: [fresh, ...previous.filter(item => item.id !== id)].slice(0, MAX_CONVERSATIONS)
  };
}
function saveAuroraChatState(storage, key, state) {
  if (!storage?.setItem) return false;
  const conversations = (Array.isArray(state?.conversations) ? state.conversations : [])
    .map(cleanConversation).filter(Boolean).slice(0, MAX_CONVERSATIONS);
  const activeConversationId = conversations.some(item => item.id === state?.activeConversationId)
    ? state.activeConversationId : conversations[0]?.id || "";
  try {
    storage.setItem(key, JSON.stringify({ version: VERSION, activeConversationId, conversations }));
    return true;
  } catch { return false; }
}
export { createAuroraChatId, createFreshAuroraChatState, loadAuroraChatState, saveAuroraChatState, titleFromMessages };
