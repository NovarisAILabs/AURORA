import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const mobileRepair = css.slice(css.lastIndexOf("/* Android/mobile chat scroll repair"));

assert.ok(mobileRepair.includes("@media (max-width:700px)"));
assert.match(mobileRepair, /html, body, #root\s*\{[\s\S]*?overflow-y:\s*auto\s*!important/);
assert.match(mobileRepair, /\.main-layout\.page-home\s*\{[\s\S]*?overflow:\s*visible\s*!important/);
assert.match(mobileRepair, /\.aurora-chat-route\s*\{[\s\S]*?overflow:\s*visible\s*!important/);
assert.match(mobileRepair, /\.aurora-chat-thread\s*\{[\s\S]*?overflow-y:\s*visible\s*!important/);
assert.match(mobileRepair, /\.aurora-chat-composer-dock\s*\{[\s\S]*?position:\s*sticky\s*!important/);
assert.match(app, /const usesDocumentScroll = \(\) => typeof window !== "undefined" && window\.innerWidth <= 700/);
assert.match(app, /window\.addEventListener\("scroll", handlePageScroll, \{ passive: true \}\)/);
assert.match(app, /window\.scrollTo\(\{ top: document\.documentElement\.scrollHeight, behavior: "smooth" \}\)/);

console.log("AURORA mobile document-scroll regression tests passed.");
