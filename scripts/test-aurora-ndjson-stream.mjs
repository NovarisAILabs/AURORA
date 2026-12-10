import assert from "node:assert/strict";
import { readAuroraNdjsonStream } from "../src/core/aurora-ndjson-stream.js";

function responseFromChunks(chunks) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    }
  }), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

const events = [
  JSON.stringify({ type: "delta", text: "Hello " }) + "\n",
  JSON.stringify({ type: "delta", text: "AURORA 🌍" }) + "\r\n",
  JSON.stringify({ type: "done", provider: "gemini", model: "test-model", routing: { mode: "auto" } }) + "\n"
].join("");
const chunks = [events.slice(0, 13), events.slice(13, 41), events.slice(41, 57), events.slice(57)];
const updates = [];
const result = await readAuroraNdjsonStream(responseFromChunks(chunks), {
  onDelta: fullText => updates.push(fullText)
});
assert.equal(result.reply, "Hello AURORA 🌍");
assert.equal(result.provider, "gemini");
assert.equal(result.model, "test-model");
assert.deepEqual(result.routing, { mode: "auto" });
assert.deepEqual(updates, ["Hello ", "Hello AURORA 🌍"]);

await assert.rejects(
  readAuroraNdjsonStream(responseFromChunks([
    JSON.stringify({ type: "delta", text: "partial" }) + "\n"
  ])),
  /ended before its completion event/
);
await assert.rejects(
  readAuroraNdjsonStream(responseFromChunks([
    JSON.stringify({ type: "error", error: "provider unavailable" }) + "\n",
    JSON.stringify({ type: "done" }) + "\n"
  ])),
  /provider unavailable/
);
await assert.rejects(
  readAuroraNdjsonStream(responseFromChunks([
    "{not-json}\n"
  ])),
  /invalid streaming event/
);
await assert.rejects(
  readAuroraNdjsonStream(responseFromChunks([
    JSON.stringify({ type: "delta", text: "x".repeat(4 * 1024 * 1024 + 1) }) + "\n",
    JSON.stringify({ type: "done" }) + "\n"
  ])),
  /size limit/
);
console.log("AURORA NDJSON stream client contracts passed.");
