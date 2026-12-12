import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");

const mobileRepair = css.slice(css.lastIndexOf("/* Android/mobile chat scroll repair"));
assert.ok(mobileRepair.includes("@media (max-width:700px)"), "mobile scroll override must be scoped to phone widths");
for (const selector of ["html, body, #root", ".app-shell", ".main-layout.page-home", ".aurora-chat-route", ".aurora-chat-page", ".aurora-chat-thread"]) {
  assert.ok(mobileRepair.includes(selector), `mobile scroll override must cover ${selector}`);
}
assert.match(mobileRepair, /\.aurora-chat-thread\s*\{[\s\S]*?overflow-y:\s*visible\s*!important/s, "mobile thread must not trap vertical scrolling");
assert.match(mobileRepair, /body\s*\{[^}]*touch-action:\s*pan-y\s*!important/s, "mobile document must allow vertical touch gestures");
assert.match(app, /const usesDocumentScroll = \(\) => typeof window !== "undefined" && window\.innerWidth <= 700/, "phone viewport must use document scrolling");
assert.match(app, /window\.addEventListener\("scroll", handlePageScroll, \{ passive: true \}\)/, "jump-to-latest state must follow page scroll");
assert.match(app, /window\.scrollTo\(\{ top: document\.documentElement\.scrollHeight, behavior: "smooth" \}\)/, "jump-to-latest must scroll the document on phones");

console.log("AURORA mobile document-scroll regression tests passed.");
