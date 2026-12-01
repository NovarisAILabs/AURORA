const CONTINUATION = /^(?:also|and|then|plus|additionally|one more thing|what about|make it|change it|instead|include|don't forget|do not forget|can you also|please also|for that|for this|that one|this one)\\b/i;
const GENERIC = new Set(["also","and","then","please","that","this","with","from","make","more","into","your","have","what","about","can","you","for","the","this","that","one","now","just","want","need","should","would","could","help"]);

export function classifyAuroraQueuedMessage(message, activePrompt = "") {
  const next = String(message || "").trim();
  const active = String(activePrompt || "").trim();
  if (!active || !next) return "separate";
  if (CONTINUATION.test(next)) return "follow_up";
  const tokens = value => new Set((value.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(token => !GENERIC.has(token)));
  const a = tokens(active), b = tokens(next);
  if (!a.size || !b.size) return "separate";
  let overlap = 0;
  for (const token of b) if (a.has(token)) overlap++;
  const ratio = overlap / Math.min(a.size, b.size);
  return overlap >= 2 && ratio >= 0.22 ? "follow_up" : "separate";
}
