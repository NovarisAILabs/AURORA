const MAX_CHAT_MESSAGE_CHARS = 6000;
const ALLOWED_ROLES = new Set(["user", "assistant"]);

function fitText(value, maxChars) {
  const content = String(value ?? "").trim();
  if (content.length <= maxChars) return content;
  const marker = "\n\n[Earlier message shortened to fit the provider limit.]";
  return content.slice(0, Math.max(0, maxChars - marker.length)).trimEnd() + marker;
}

export function prepareAuroraApiMessages(messages, maxChars = MAX_CHAT_MESSAGE_CHARS) {
  const safe = (Array.isArray(messages) ? messages : [])
    .filter(message => message && ALLOWED_ROLES.has(message.role))
    .map(message => {
      const content = fitText(typeof message.content === "string" ? message.content : String(message.content ?? ""), maxChars);
      if (!content) return null;
      const result = { role: message.role, content };
      if (message.role === "user") {
        for (const key of ["image", "document", "media"]) {
          const value = message[key];
          if (value && typeof value === "object" && !Array.isArray(value)) {
            result[key] = { mimeType: String(value.mimeType || ""), data: String(value.data || "") };
            break;
          }
        }
      }
      return result;
    })
    .filter(Boolean);
  return safe.slice(-20);
}

export { MAX_CHAT_MESSAGE_CHARS };
