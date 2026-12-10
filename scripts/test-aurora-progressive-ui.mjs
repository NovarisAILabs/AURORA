import assert from "node:assert/strict";
import { parseStreamingMarkdown, repairStreamingMarkdown } from "../src/core/aurora-stream-markdown.js";
import { getAuroraProgressiveVisualBlocks } from "../src/core/aurora-visual-response-engine.js";
import { isAllowedMcpAppUrl } from "../src/components/aurora-mcp-app-policy.js";
assert.equal(repairStreamingMarkdown("Hello [OpenAI](https://open", { complete: false }), "Hello ");
assert.equal(repairStreamingMarkdown("Hello [OpenAI](https://openai.com).", { complete: false }), "Hello [OpenAI](https://openai.com).");
assert.equal(repairStreamingMarkdown("Hello **", { complete: false }), "Hello ");
assert.equal(repairStreamingMarkdown("Hello **world**", { complete: false }), "Hello **world**");
assert.equal(repairStreamingMarkdown("Hello [OpenAI](https://open)", { complete: true }), "Hello [OpenAI](https://open)");
const fence = String.fromCharCode(96).repeat(3);
const parsed = parseStreamingMarkdown("# Heading\n\n- One\n- Two\n\n" + fence + "js\nconst x = 1;", { complete: false });
assert.equal(parsed.blocks[0].type, "heading");
assert.equal(parsed.blocks[1].type, "list");
assert.equal(parsed.blocks[2].type, "code");
assert.equal(parsed.blocks[2].complete, false);
assert.equal(isAllowedMcpAppUrl("https://widgets.example/app", ["https://widgets.example"], "https://aurora.example"), true);
assert.equal(isAllowedMcpAppUrl("https://widgets.example.evil.test/app", ["https://widgets.example"], "https://aurora.example"), false);
assert.equal(isAllowedMcpAppUrl("javascript:alert(1)", ["https://widgets.example"], "https://aurora.example"), false);
assert.equal(isAllowedMcpAppUrl("http://widgets.example", ["http://widgets.example"], "https://aurora.example"), false);
assert.equal(isAllowedMcpAppUrl("https://aurora.example/frame", ["https://aurora.example"], "https://aurora.example"), false);
const progressiveVisuals = [
  { type: "chart", title: "Later", afterParagraph: 2 },
  { type: "table", title: "Early", afterParagraph: 1 },
  { type: "gallery", title: "At start", afterParagraph: 0 },
  { type: "source", title: "At completion" }
];
assert.deepEqual(getAuroraProgressiveVisualBlocks(progressiveVisuals, 0).map(item => item.title), ["At start"]);
assert.deepEqual(getAuroraProgressiveVisualBlocks(progressiveVisuals, 1).map(item => item.title), ["At start", "Early"]);
assert.deepEqual(getAuroraProgressiveVisualBlocks(progressiveVisuals, 2).map(item => item.title), ["At start", "Early", "Later"]);
assert.deepEqual(getAuroraProgressiveVisualBlocks(progressiveVisuals, 0, true).map(item => item.title), ["At start", "Early", "Later", "At completion"]);
console.log("AURORA progressive Markdown and Generative UI contracts passed.");
