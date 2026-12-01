const MAX_CHAT_MESSAGE_CHARS = 6000;

export function prepareAuroraApiMessages(messages, maxChars = MAX_CHAT_MESSAGE_CHARS) {
  return (Array.isArray(messages) ? messages : [])
    .filter(message => message && ["user", "assistant", "system"].includes(message.role))
    .map(message => {
      let content = typeof message.content === "string" ? message.content : String(message.content ?? "");
      if (message.role === "assistant") {
        const before = content;
        content = content.replace(/<aurora-artifact>\s*[\s\S]*?\s*<\/aurora-artifact>/gi, "[Previous app artifact is retained in the AURORA workspace.]");
        if (content.length > maxChars && /(?:<!doctype html>|<html|function\s+render|const\s+DEMO_)/i.test(content)) {
          content = "[Previous assistant response contained a large app/code artifact. Its editable files are retained separately in the AURORA workspace.]";
        }
        if (content === before && content.length > maxChars) {
          content = content.slice(0, maxChars - 80).trimEnd() + "\n\n[Earlier response text shortened to fit the chat context limit.]";
        }
      }
      if (content.length > maxChars) {
        content = content.slice(0, maxChars - 80).trimEnd() + "\n\n[Message shortened to fit the 6,000-character provider limit.]";
      }
      const { artifact, workflow, routing, agentCollaboration, ...safeMessage } = message;
      return { ...safeMessage, content };
    });
}

export { MAX_CHAT_MESSAGE_CHARS };
