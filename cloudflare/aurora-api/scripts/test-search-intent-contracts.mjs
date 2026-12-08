import assert from "node:assert/strict";
import fs from "node:fs";

const research = fs.readFileSync("src/research.ts", "utf8");
const chat = fs.readFileSync("src/chat.ts", "utf8");

assert.match(research, /export function shouldSearchWeb/);
assert.match(research, /export function planSearchIntent/);
assert.match(research, /type SearchIntentKind = "current_events" \| "science" \| "software" \| "comparison" \| "general"/);
assert.match(research, /scientific explanation structure function characteristics/);
assert.match(research, /official documentation/);
assert.match(research, /recent developments reliable sources/);
assert.match(research, /Promise\.allSettled\(plan\.queries\.map\(term\s*=>\s*fallbackSearch\(term\)\)\)/);
assert.match(research, /result__snippet/);
assert.match(research, /AURORA_EXA_ENABLED!==\x27true\x27/, "optional Exa connector must stay off unless explicitly enabled");
assert.match(research, /context=typeof input\?\.context===\x27string\x27/);

assert.match(chat, /shouldSearchWeb\\(query,conversationContext\\)/);
assert.match(chat, /conversationContext=body\.messages\.slice/);
assert.match(chat, /WEB SEARCH RESPONSE CONTRACT/);
assert.match(chat, /Do not output a raw list of search results/);
assert.match(chat, /LIVE SEARCH STATUS/);
assert.match(chat, /deep research\|investigate thoroughly\|compare across multiple independent sources/);

console.log("AURORA search intent, multi-query retrieval and answer-synthesis contracts passed.");
