/**
 * Coalesces high-frequency stream deltas into bounded UI updates.
 * The latest complete accumulated response is flushed at most once per window.
 */
export function createAuroraStreamUpdateBuffer(onFlush, {
  delayMs = 30,
  schedule = setTimeout,
  cancelSchedule = clearTimeout
} = {}) {
  if (typeof onFlush !== "function") throw new TypeError("A stream buffer requires an onFlush callback.");
  const interval = Math.max(0, Math.min(250, Number(delayMs) || 0));
  let timer = null;
  let pending;
  let closed = false;

  const flush = () => {
    if (timer !== null) cancelSchedule(timer);
    timer = null;
    if (pending === undefined || closed) return false;
    const value = pending;
    pending = undefined;
    onFlush(value);
    return true;
  };

  const push = value => {
    if (closed || typeof value !== "string") return;
    pending = value;
    if (timer === null) timer = schedule(() => { timer = null; flush(); }, interval);
  };

  const cancel = () => {
    if (timer !== null) cancelSchedule(timer);
    timer = null;
    pending = undefined;
    closed = true;
  };

  return Object.freeze({ push, flush, cancel });
}
