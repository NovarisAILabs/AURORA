import assert from "node:assert/strict";
import fs from "node:fs";
import * as ts from "typescript";

const researchSource = fs.readFileSync("src/research.ts", "utf8");
const chat = fs.readFileSync("src/chat.ts", "utf8");
const compiled = ts.transpileModule(researchSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 }
}).outputText;
const research = await import("data:text/javascript;base64," + Buffer.from(compiled).toString("base64"));
const { shouldSearchWeb, planSearchIntent } = research;

assert.equal(shouldSearchWeb("An amoeba naww", "Research something for me. On a pic of amoeba"), true,
  "a short subject clarification must continue the active research request");
assert.equal(shouldSearchWeb("What does it eat?", "Research something for me. On a pic of amoeba"), true,
  "contextual follow-up questions must remain attached to the active research topic");
assert.equal(shouldSearchWeb("Thanks", "Research something for me. On a pic of amoeba"), false,
  "acknowledgements must not trigger unnecessary web searches");
assert.equal(shouldSearchWeb("Yes", "Research something for me. On a pic of amoeba"), false,
  "simple confirmations must not trigger unnecessary web searches");

const amoebaPlan = planSearchIntent("An amoeba naww", "Research something for me. On a pic of amoeba");
assert.equal(amoebaPlan.intent, "science", "amoeba requests must use the science intent");
assert.equal(amoebaPlan.freshness, "evergreen");
assert.match(amoebaPlan.topic, /amoeba/i);
assert.ok(amoebaPlan.queries.length >= 2 && amoebaPlan.queries.length <= 3,
  "research should create a small, targeted query set");
assert.ok(amoebaPlan.queries.some(query => /scientific explanation/i.test(query)),
  "science searches must include an explanatory query");
assert.ok(!/amoeba music/i.test(amoebaPlan.queries.join(" ")),
  "amoeba subject research must not drift toward the unrelated music brand");

const habitatPlan = planSearchIntent("What about its habitat?", "Research something for me. On a pic of amoeba");
assert.equal(habitatPlan.intent, "science");
assert.match(habitatPlan.topic, /amoeba/i, "follow-up topic extraction must preserve the original subject");

const currentPlan = planSearchIntent("What are the latest Cloudflare Workers updates?");
assert.equal(currentPlan.intent, "software");
assert.equal(currentPlan.freshness, "current");
assert.ok(currentPlan.queries.some(query => /official documentation/i.test(query)));

assert.match(researchSource, /export function shouldSearchWeb/);
assert.match(researchSource, /export function planSearchIntent/);
assert.match(researchSource, /type SearchIntentKind = "current_events" \| "science" \| "software" \| "comparison" \| "general"/);
assert.match(researchSource, /scientific explanation structure function characteristics/);
assert.match(researchSource, /official documentation/);
assert.match(researchSource, /recent developments reliable sources/);
assert.match(researchSource, /Promise\.allSettled\(plan\.queries\.map\(term\s*=>\s*fallbackSearch\(term\)\)\)/);
assert.match(researchSource, /result__snippet/);
assert.match(researchSource, /AURORA_EXA_ENABLED!==\x27true\x27/, "optional Exa connector must stay off unless explicitly enabled");
assert.match(researchSource, /context=typeof input\?\.context===\x27string\x27/);

assert.match(chat, /shouldSearchWeb\(query,conversationContext\)/);
assert.match(chat, /conversationContext=body\.messages\.slice/);
assert.match(chat, /WEB SEARCH RESPONSE CONTRACT/);
assert.match(chat, /raw list of search results/);
assert.match(chat, /LIVE SEARCH STATUS/);
assert.match(chat, /deep research\|investigate thoroughly\|compare across multiple independent sources/);

console.log("AURORA live search intent, contextual follow-ups, targeted retrieval and synthesis contracts passed.");
