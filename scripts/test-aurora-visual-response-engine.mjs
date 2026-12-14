import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const appSource = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const stylesSource = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const workerSource = readFileSync(new URL("../cloudflare/aurora-api/src/chat.ts", import.meta.url), "utf8");
assert.match(workerSource, /CARD-FIRST CAPABILITY PRESENTATION/);
assert.match(workerSource, /A single response may combine complementary cards/);
const inlineRenderer = appSource.match(/function renderInlineText\(text, keyPrefix\) \{([\s\S]*?)\n\}/)?.[1] || "";
assert.match(inlineRenderer, /const seenImages = new Set\(\)/, "renderInlineText must declare its image de-duplication set locally");
assert.match(inlineRenderer, /seenImages\.has\(imageUrl\)/, "image rendering should deduplicate repeated URLs");
assert.match(inlineRenderer, /seenImages\.add\(imageUrl\)/, "image rendering should record URLs it has rendered");
const sendMessageSource = appSource.match(/function sendMessage\([\s\S]*?(?=\n\s*sendMessageRef\.current)/)?.[0] || "";
assert.match(sendMessageSource, /let networkStreamMessageId = null/, "stream message id must be declared in sendMessage scope so success and catch handlers can access it");
assert.doesNotMatch(sendMessageSource, /const networkStreamMessageId =/, "stream message id must not be block-scoped inside the try body");
assert.match(sendMessageSource, /if \(networkStreamMessageId\) setMessages/, "error cleanup must tolerate failures before a stream message is created");
assert.match(appSource, /message-rich-content-body/, "long responses must use a collapsible content wrapper");
assert.match(appSource, /"Show more"/, "long responses must expose a Show more control");
assert.match(appSource, /"Show less"/, "expanded responses must expose a Show less control");
assert.match(stylesSource, /\.aurora-chat-composer textarea[^\n]*background:transparent!important/, "composer textarea must not render its own colored fill");
assert.match(stylesSource, /\.aurora-chat-composer textarea[^\n]*border:0!important/, "composer textarea must not render a nested input box");
import { AURORA_VISUAL_COMPONENTS, composeAuroraResponse, normalizeAuroraVisualResponse, validateAuroraVisualBlock } from "../src/core/aurora-visual-response-engine.js";
const plain = composeAuroraResponse("Hi, how are you?");
assert.equal(plain.strategy, "text", "simple responses should stay conversational");
const mixed = composeAuroraResponse("A short lesson\n\n![Leaf | Source: https://example.org/page](https://images.example.org/leaf.jpg)");
assert.equal(mixed.strategy, "mixed");
assert.equal(mixed.placements.length, 1);
assert.equal(mixed.placements[0].afterParagraph, 1);
const gallery = validateAuroraVisualBlock({ type:"gallery", title:"Cell structures", layout:"grid", images:[
 {url:"https://images.example.org/a.jpg", title:"Cell A", sourceUrl:"https://example.org/a", originalUrl:"https://images.example.org/a-full.jpg", mimeType:"image/jpeg", retrievedAt:"2026-12-09T10:00:00Z"},
 {url:"https://images.example.org/a.jpg", title:"Duplicate"},
 {url:"javascript:alert(1)", title:"Unsafe"}
]});
assert.equal(gallery.ok, true);
assert.equal(gallery.value.images.length, 1, "duplicate and unsafe images must be removed");
assert.equal(gallery.value.images[0].sourceUrl, "https://example.org/a");
assert.equal(gallery.value.images[0].originalUrl, "https://images.example.org/a-full.jpg");
assert.equal(gallery.value.images[0].mimeType, "image/jpeg");
assert.equal(gallery.value.images[0].retrievedAt, "2026-12-09T10:00:00Z");
assert.equal(validateAuroraVisualBlock({type:"gallery",title:"Empty",images:[]}).ok, false);
assert.equal(validateAuroraVisualBlock({type:"unknown",title:"No"}).ok, false);
assert.equal(validateAuroraVisualBlock({type:"table",title:"Bad",headers:[],rows:[]}).ok, false);
assert.equal(validateAuroraVisualBlock({type:"chart",title:"Data",chartType:"donut",data:[{label:"A",value:2},{label:"B",value:"x"}]}).value.data.length, 1);
assert.equal(validateAuroraVisualBlock({type:"chart",title:"Data",chartType:"donut",data:[{label:"A",value:2}]}).value.chartType, "donut");
assert.equal(validateAuroraVisualBlock({type:"map",title:"Place",address:"Lagos",mapUrl:"https://maps.example.org"}).value.address, "Lagos");
for (const type of ["card","image","gallery","comparison","chart","table","diagram","timeline","expandable","source","metrics","status","checklist","flow","interactive","research","action","map","generative-ui"]) {
  assert.ok(AURORA_VISUAL_COMPONENTS.includes(type), type + " must remain a supported AURORA visual block type");
}
const rendererSource = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
assert.match(rendererSource, /function StructuredVisual/);
assert.match(rendererSource, /AuroraVisualProtocolBlock data=\{data\}/);
assert.match(rendererSource, /data.type === "map"/);
assert.match(appSource, /getAuroraProgressiveVisualBlocks\(pendingVisualBlocks, position, complete\)/, "visual cards must respect paragraph placement while streaming");
assert.match(appSource, /if \(!isStreaming\) appendVisualBlocks\(Infinity, true\)/, "unanchored visual cards must flush after the complete written answer");
assert.doesNotMatch(appSource, /if \(!isStreaming\) appendVisualBlocks\(Infinity\);/, "final visual flush must explicitly release unanchored blocks");
const visualStylesSource = readFileSync(new URL("../src/components/AuroraVisualResponse.css", import.meta.url), "utf8");
assert.match(visualStylesSource, /Cards are supporting content: keep them inside the chat column and proportionate/);
assert.match(visualStylesSource, /width:min\(100%,680px\)/);

assert.equal(validateAuroraVisualBlock({type:"metrics",title:"Summary",metrics:[{label:"Count",value:4}]}).value.metrics[0].value, "4");
assert.equal(validateAuroraVisualBlock({type:"status",title:"Update",status:"stale"}).value.status, "stale");
assert.equal(validateAuroraVisualBlock({type:"action",title:"Actions",actions:[{label:"Open",url:"javascript:alert(1)"}]}).value.actions[0].url, "");
const normalized = normalizeAuroraVisualResponse({provider:"claude",content:"Hello",ui:[
 {type:"image",title:"Leaf",image:{url:"https://images.example.org/leaf.jpg",alt:"A leaf"}},
 {type:"image",title:"Unsafe",image:{url:"javascript:alert(1)"}}
]});
assert.equal(normalized.text, "Hello");
assert.equal(normalized.blocks.length, 1);
assert.equal(normalized.errors[0], "invalid_image_url");
console.log("AURORA visual response engine tests passed");

const bento = validateAuroraVisualBlock({type:"gallery",title:"NVIDIA",layout:"bento",images:[
 {url:"https://images.example.org/a.jpg",title:"AI accelerator"},
 {url:"https://images.example.org/b.jpg",title:"Data centre"},
 {url:"https://images.example.org/c.jpg",title:"Gaming GPU"}
]});
assert.equal(bento.ok, true);
assert.equal(bento.value.layout, "bento", "bento gallery layout must survive protocol validation");

const weatherCard = validateAuroraVisualBlock({ type:"weather", title:"AURORA Weather Insight", location:"Lagos, Nigeria", updatedAt:"2026-12-14T07:00", source:"Open-Meteo", current:{description:"Partly cloudy",temperature:30,feelsLike:33,humidity:72,windSpeed:12,windUnit:"km/h",temperatureUnit:"°C",rainChance:null}, forecast:[{date:"2026-12-14",description:"Light showers",high:31,low:25,rainChance:40}] });
assert.equal(weatherCard.ok, true, "weather insight cards should validate");
assert.equal(weatherCard.value.current.rainChance, null, "unknown current rain probability must stay unknown");
assert.equal(weatherCard.value.forecast.length, 1);
assert.equal(validateAuroraVisualBlock({type:"weather",title:"Weather",location:"",current:{description:"Clear",temperature:22}}).ok, false);
const weatherRenderer = readFileSync(new URL("../src/components/AuroraVisualResponse.jsx", import.meta.url), "utf8");
assert.match(weatherRenderer, /WeatherInsightCard/);
assert.match(weatherRenderer, /data.type === "weather"/);
assert.match(readFileSync(new URL("../src/components/AuroraVisualResponse.css", import.meta.url), "utf8"), /\.aurora-weather-card/);
