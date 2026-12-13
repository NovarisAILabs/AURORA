import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const mobileRepair = css.slice(css.lastIndexOf("/* AURORA contained chat workspace: fixed app shell"));

assert.ok(mobileRepair.includes("@media (max-width:700px)"));
assert.match(mobileRepair, /\.app-shell:has\(\.main-layout\.page-home\)[\s\S]*?height:\s*100dvh/s);
assert.match(mobileRepair, /\.main-layout\.page-home\s*\{[\s\S]*?overflow:hidden\s*!important/s);
assert.match(mobileRepair, /\.aurora-chat-route,.aurora-chat-page\s*\{[\s\S]*?overflow:hidden\s*!important/s);
assert.match(mobileRepair, /\.aurora-chat-thread\s*\{[\s\S]*?overflow-y:auto\s*!important/s);
assert.match(mobileRepair, /\.aurora-chat-composer-dock\s*\{[\s\S]*?flex:0 0 auto\s*!important/s);
assert.match(mobileRepair, /grid-template-rows:\s*auto minmax\(0,1fr\) auto/, "chat layout must reserve a dedicated final row for the composer");
assert.match(app, /const scrollToLatest = \(\) => \{\s*const element = scrollRef\.current/s);
assert.doesNotMatch(app, /usesDocumentScroll|document\.documentElement\.scrollHeight|window\.scrollTo\(/);

console.log("AURORA contained mobile chat scroll regression tests passed.");
