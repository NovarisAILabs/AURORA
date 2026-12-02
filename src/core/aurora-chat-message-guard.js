const MAX_CHAT_MESSAGE_CHARS = 6000;
const MAX_CHAT_MESSAGES = 20;
const ALLOWED_ROLES = new Set(["user", "assistant"]);
const ARTIFACT_HISTORY_NOTE = "[Previous generated artifact omitted from chat history; its editable project files are supplied separately when needed.]";

function fitText(value, maxChars) {
  const content = String(value ?? "").trim();
  if (content.length <= maxChars) return content;
  const marker = "\n\n[Earlier message shortened to fit the provider limit.]";
  return content.slice(0, Math.max(0, maxChars - marker.length)).trimEnd() + marker;
}

function normaliseMessage(message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) return null;
  const role = message.role === "model" ? "assistant" : message.role;
  if (!ALLOWED_ROLES.has(role)) return null;
  const rawContent = typeof message.content === "string" ? message.content : typeof message.text === "string" ? message.text : "";
  let content = rawContent.trim();
  if (!content) return null;
  if (role === "assistant" && /<aurora-artifact>[\s\S]*?<\/aurora-artifact>/i.test(content)) {
    content = content.replace(/<aurora-artifact>[\s\S]*?<\/aurora-artifact>/ig, ARTIFACT_HISTORY_NOTE).trim();
  }
  content = fitText(content, MAX_CHAT_MESSAGE_CHARS);
  if (!content) return null;
  const result = { role, content };
  if (role === "user") {
    for (const key of ["image", "document", "media"]) {
      const value = message[key];
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const mimeType = typeof value.mimeType === "string" ? value.mimeType : "";
      const data = typeof value.data === "string" ? value.data : "";
      if (mimeType && data && /^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
        result[key] = { mimeType, data };
        break;
      }
    }
  }
  return result;
}

export function prepareAuroraApiMessages(messages, maxChars = MAX_CHAT_MESSAGE_CHARS) {
  const limit = Math.max(1, Math.min(MAX_CHAT_MESSAGE_CHARS, Number(maxChars) || MAX_CHAT_MESSAGE_CHARS));
  const safe = (Array.isArray(messages) ? messages : []).map(normaliseMessage).filter(Boolean);
  const recent = safe.slice(-MAX_CHAT_MESSAGES);
  return recent.map(message => ({ ...message, content: fitText(message.content, limit) })).filter(message => message.content.trim());
}

export { MAX_CHAT_MESSAGE_CHARS, MAX_CHAT_MESSAGES, ARTIFACT_HISTORY_NOTE };
