const MAX_STREAM_LINE_LENGTH = 1024 * 1024;
const MAX_STREAM_REPLY_LENGTH = 4 * 1024 * 1024;

export async function readAuroraNdjsonStream(response, { onDelta } = {}) {
  const reader = response?.body?.getReader?.();
  if (!reader) throw new Error("AURORA opened a streaming response without a readable body.");

  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  let metadata = null;
  let streamError = "";

  const consumeLine = line => {
    const value = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (!value.trim()) return;
    if (value.length > MAX_STREAM_LINE_LENGTH) throw new Error("AURORA received an oversized streaming event.");
    let event;
    try {
      event = JSON.parse(value);
    } catch {
      throw new Error("AURORA received an invalid streaming event.");
    }
    if (!event || typeof event !== "object" || Array.isArray(event)) return;
    if (event.type === "delta") {
      if (metadata) throw new Error("AURORA received text after the stream completed.");
      if (typeof event.text !== "string" || !event.text) return;
      reply += event.text;
      if (reply.length > MAX_STREAM_REPLY_LENGTH) throw new Error("AURORA's response exceeded the streaming size limit.");
      onDelta?.(reply, event.text);
    } else if (event.type === "done") {
      metadata = {
        provider: typeof event.provider === "string" ? event.provider : undefined,
        model: typeof event.model === "string" ? event.model : undefined,
        routing: event.routing && typeof event.routing === "object" ? event.routing : undefined
      };
    } else if (event.type === "error") {
      streamError = String(event.error || "The AI provider stream failed.").slice(0, 500);
    }
  };

  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      buffer += decoder.decode(part.value, { stream: true });
      if (buffer.length > MAX_STREAM_LINE_LENGTH && !buffer.includes("\n")) {
        throw new Error("AURORA received an oversized streaming event.");
      }
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) consumeLine(line);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeLine(buffer);
  } catch (error) {
    try { await reader.cancel(error); } catch {}
    throw error;
  } finally {
    try { reader.releaseLock(); } catch {}
  }

  if (streamError) throw new Error(streamError);
  if (!metadata) throw new Error("AURORA's response stream ended before its completion event.");
  if (!reply.trim()) throw new Error("AURORA's provider stream returned no text.");
  return { reply, ...metadata };
}
