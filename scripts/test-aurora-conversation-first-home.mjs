import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

assert.match(app, /Hi, I'm AURORA\./, "home should greet the user as a conversation platform");
assert.match(app, /aurora-recent-chats/, "home should expose recent conversations");
assert.match(app, /onSelectConversation\?\.\(item\.id\)/, "recent conversations should reopen the selected chat");
assert.match(app, /Open AURORA tools, plugins and agents/, "advanced tools should remain reachable from the composer");
assert.doesNotMatch(app, /aurora-welcome-modes/, "dashboard-like mode tiles should be removed from the home welcome");
assert.doesNotMatch(app, /aurora-chat-map-trigger/, "maps should not compete with the primary composer actions");
assert.match(styles, /\.aurora-chat-composer:focus-within/, "composer should have a clear focused hero state");
assert.match(styles, /\.aurora-recent-chat-list/, "recent chats should have a dedicated responsive layout");
console.log("AURORA conversation-first home checks passed.");
