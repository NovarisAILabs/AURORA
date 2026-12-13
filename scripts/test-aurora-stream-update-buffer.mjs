import assert from "node:assert/strict";
import { createAuroraStreamUpdateBuffer } from "../src/core/aurora-stream-update-buffer.js";

let scheduled = [];
let cancelled = [];
const received = [];
const buffer = createAuroraStreamUpdateBuffer(value => received.push(value), {
  delayMs: 30,
  schedule: (callback, delay) => { const handle = { callback, delay }; scheduled.push(handle); return handle; },
  cancelSchedule: handle => cancelled.push(handle)
});

buffer.push("H");
buffer.push("He");
buffer.push("Hello");
assert.equal(scheduled.length, 1, "many deltas should schedule only one UI update");
assert.equal(scheduled[0].delay, 30);
scheduled[0].callback();
assert.deepEqual(received, ["Hello"], "flush should publish the latest accumulated response once");
assert.equal(buffer.flush(), false, "empty flush should be a no-op");

buffer.push("Hello world");
assert.equal(buffer.flush(), true, "final flush should publish pending text immediately");
assert.deepEqual(received, ["Hello", "Hello world"]);

buffer.push("discard me");
buffer.cancel();
assert.equal(buffer.flush(), false, "cancelled buffers must not publish stale updates");
buffer.push("ignored");
assert.deepEqual(received, ["Hello", "Hello world"]);
assert.throws(() => createAuroraStreamUpdateBuffer(null), /onFlush callback/);

console.log("AURORA 30ms stream update buffering tests passed.");
