import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const visual = readFileSync(new URL("../src/components/AuroraVisualResponse.jsx", import.meta.url), "utf8");
const mobileRepair = css.slice(css.lastIndexOf("/* AURORA contained chat workspace: fixed app shell"));
assert.ok(mobileRepair.includes("@media (max-width:700px)"), "phone layout override must be scoped to mobile widths");
for (const selector of [".app-shell:has(.main-layout.page-home)", ".main-layout.page-home", ".aurora-chat-route", ".aurora-chat-page", ".aurora-chat-thread", ".aurora-chat-composer-dock"]) {
  assert.ok(mobileRepair.includes(selector), `contained chat layout must cover ${selector}`);
}
assert.match(mobileRepair, /\.app-shell:has\(\.main-layout\.page-home\)[\s\S]*?height:\s*100dvh/s, "chat app shell must stay within the viewport");
assert.match(mobileRepair, /\.aurora-chat-thread\s*\{[\s\S]*?overflow-y:\s*auto/s, "messages must own vertical scrolling");
assert.match(mobileRepair, /\.aurora-chat-composer-dock\s*\{[\s\S]*?flex:\s*0 0 auto/s, "composer must remain outside the message scroller");
assert.match(app, /const scrollToLatest = \(\) => \{\s*const element = scrollRef\.current/s, "jump-to-latest must target the message scroller");
assert.doesNotMatch(app, /usesDocumentScroll|document\.documentElement\.scrollHeight|window\.scrollTo\(/, "chat must not scroll the whole document");
assert.match(app, /createFreshAuroraChatState\(localStorage, chatStorageKey, legacyChatStorageKey\)/, "startup must create a fresh conversation from preserved history");
assert.match(app, /setMessages\(\[\]\)/, "fresh startup must show an empty conversation");
assert.match(app, /originalUrl: safeVisualUrl\(item\.downloadUrl \|\| item\.originalUrl \|\| item\.original\)/, "image search must retain an original-file fallback");
assert.match(visual, /if \(!usingOriginal && originalUrl\) setUsingOriginal\(true\)/, "image cards must retry the original file when thumbnails fail");
assert.match(visual, /referrerPolicy="no-referrer"/, "image cards must avoid leaking referrers to media hosts");

console.log("AURORA contained mobile chat, fresh-session history, and image fallback contracts passed.");
