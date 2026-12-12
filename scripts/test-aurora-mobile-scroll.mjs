import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");

assert.match(css, /@media\s*\(max-width:\s*700px\)[\s\S]*?html\s*\{[\s\S]*?overflow-y:auto\s*!important/);\nassert.match(css, /body,\s*#root\s*\{[\s\S]*?overflow-y:visible\s*!important/);
assert.match(css, /\.main-layout\.page-home\s*\{[\s\S]*?overflow:visible\s*!important/);
assert.match(css, /\.aurora-chat-thread\s*\{[\s\S]*?overflow:visible\s*!important/);
assert.match(css, /\.aurora-chat-composer-dock\s*\{[\s\S]*?position:sticky\s*!important/);
assert.match(app, /const usesDocumentScroll = \(\) => typeof window !== "undefined" && window\.innerWidth <= 700/);
assert.match(app, /window\.addEventListener\("scroll", handlePageScroll, \{ passive: true \}\)/);
assert.match(app, /window\.scrollTo\(\{ top: document\.documentElement\.scrollHeight, behavior: "smooth" \}\)/);
console.log("AURORA mobile document-scroll regression tests passed.");
