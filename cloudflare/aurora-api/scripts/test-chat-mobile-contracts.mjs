import assert from "node:assert/strict";
import fs from "node:fs";

const app = fs.readFileSync("../../src/App.jsx", "utf8");
const css = fs.readFileSync("../../src/styles.css", "utf8");
const chat = fs.readFileSync("src/chat.ts", "utf8");

assert.match(chat, /type:"generative-ui"/, "the chat model must know the native Generative UI schema");
assert.match(chat, /component:"slider"/, "the model prompt must advertise supported interactive controls");
assert.match(chat, /type:"mcp-app"/, "the model prompt must advertise the guarded embedded-app surface");
assert.match(chat, /live MCP tool results for this turn include an explicit app object/, "MCP app cards must be grounded in live MCP tool results");
assert.match(chat, /never invent or derive them/, "MCP app metadata must never be fabricated");
assert.match(chat, /function streamReply\(/, "Cloudflare chat must expose a provider stream proxy");
assert.match(chat, /application\/x-ndjson/, "Provider tokens must be forwarded as newline-delimited events");
assert.match(chat, /wantsStream=body\.stream===true;/, "Streaming must remain explicitly opt-in for every supported task");
assert.match(chat, /task==='document'&&\['openrouter','gemini'\]\.includes\(provider\)/, "PDF streams must be restricted to providers with supported document payloads");
assert.match(chat, /task==='media'&&provider==='gemini'/, "Audio/video streams must use the supported Gemini multimodal transport");
assert.match(chat, /task==='image'&&\['groq','openrouter','openai','anthropic','gemini'\]\.includes\(provider\)/, "Image streams must use providers with explicit image payload support");
assert.match(app, /const useProviderStream = !deepWork \|\| stage\.id === \"review\";/, "Deep-work must stream only its final reviewed deliverable, not internal planning stages");
assert.match(chat, /streamGenerateContent\?alt=sse/, "Gemini requests must use its streaming generation endpoint");
assert.match(chat, /stream:true/, "OpenAI-compatible providers must receive native stream requests");

assert.match(app, /const sourceText = String\(content \|\| ""\)/,
  "source extraction must normalize content before collecting citations");
assert.ok(app.includes("replace(/!\\["), "markdown image URLs must be excluded from the Sources drawer");
assert.ok(app.includes("replace(/```["), "fenced code examples must be excluded from the Sources drawer");
assert.match(app, /className="message-table-wrap"/);
assert.match(app, /message-code-shell/, "streaming and completed code blocks must retain the responsive code shell");
assert.match(app, /className="message-sources"/);
assert.match(app, /aurora-visual-chart|aurora-interactive-card/);

assert.match(css, /@media\(max-width:600px\)\{[\s\S]*?\.aurora-chat-thread\{overflow-x:hidden\}/,
  "mobile conversation must not create page-wide horizontal overflow");
assert.match(css, /\.message-table-wrap\{max-width:100%;overflow-x:auto/,
  "wide tables must scroll within their own container");
assert.match(css, /\.message-code-shell \.message-code-block\{max-width:100%;overflow-x:auto/,
  "code blocks must scroll horizontally without widening the page");
assert.match(css, /\.message-sources summary\{min-width:0;flex-wrap:wrap\}/,
  "source drawers must wrap on narrow screens");
assert.match(css, /\.aurora-visual-chart,\.aurora-interactive-card,\.structured-visual\{min-width:0;max-width:100%\}/,
  "charts and educational cards must remain viewport constrained");
assert.match(css, /env\(safe-area-inset-bottom\)/,
  "the chat composer must respect Android bottom safe areas");

console.log("AURORA mobile rich-response layout and citation-source contracts passed.");
