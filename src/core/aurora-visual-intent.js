const VISUAL_ACTION = /\\b(?:show|find|get|pull|bring|display|give me|can i see|let me see|i need|i want|draw|help me draw|how do i draw)\\b/i;
const VISUAL_NOUN = /\\b(?:pics?|pictures?|photos?|images?|diagrams?|visual references?|illustrations?)\\b/i;
const FILLER_PREFIX = /^(?:(?:hey aurora|aurora|okay|ok|alright|right|naww|na|now|please|abeg|oya|hi|hello)[\\s,!.]*)+/i;

function parseAuroraVisualIntent(message) {
  const original = String(message || "").trim();
  if (!original || !VISUAL_ACTION.test(original) || !VISUAL_NOUN.test(original)) return null;
  let query = original.replace(FILLER_PREFIX, "").trim();
  query = query
    .replace(/^(?:please\\s+)?(?:can you\\s+)?(?:show|find|get|pull|bring|display)\\s+(?:me\\s+)?/i, "")
    .replace(/^(?:give me|can i see|let me see|i need|i want|draw|help me draw|how do i draw)\\s+/i, "")
    .replace(/^(?:(?:a|an|some|the)\\s+)?(?:pics?|pictures?|photos?|images?|diagrams?|visual references?|illustrations?)\\s+(?:of|for)\\s+/i, "")
    .replace(/^(?:a|an|the)\\s+/i, "")
    .replace(/\\b(?:pics?|pictures?|photos?|images?|diagrams?|visual references?|illustrations?)\\b/ig, " ")
    .replace(/\\b(?:please|for me|thanks?|thank you|abeg|oo|na|naww|now)\\b/ig, " ")
    .replace(/^[\\s,.:;!?-]+|[\\s,.:;!?-]+$/g, "")
    .replace(/\\s+/g, " ")
    .trim();
  if (!query) return null;
  return Object.freeze({ query: query.slice(0, 240), original });
}

export { parseAuroraVisualIntent };
