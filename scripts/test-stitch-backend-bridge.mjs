import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, bridge, workerConfig, envGuide, chat] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/stitch-backend-bridge.js', import.meta.url), 'utf8'),
  readFile(new URL('../cloudflare/aurora-api/wrangler.jsonc', import.meta.url), 'utf8'),
  readFile(new URL('../docs/integrations/AURORA_API_KEYS_AND_SECRETS_SETUP.md', import.meta.url), 'utf8'),
  readFile(new URL('../cloudflare/aurora-api/src/chat.ts', import.meta.url), 'utf8')
]);

assert.ok(html.includes('window.__AURORA_BACKEND_BRIDGE__?.sendPrompt(promptText, instant)'), 'Stitch sendPrompt must delegate to the backend bridge');
assert.match(html, /src="\/src\/stitch-backend-bridge\.js"/);
assert.match(bridge, /fetch\(API\('\/api\/chat'\)/);
assert.match(bridge, /stream: true/);
assert.match(bridge, /composer\.value = ''/);
assert.match(bridge, /preferredProvider/);
assert.match(bridge, /\/api\/providers/);
assert.match(bridge, /\/api\/health/);
assert.match(bridge, /aurora\.stitch\.threads\.v1/);
assert.match(bridge, /runExploreSearch/);
assert.match(bridge, /API\('\/api\/search'\)/);
assert.match(bridge, /siri-quick-ask-form/);
assert.match(bridge, /prepareAuroraChatUIResponse/);
assert.match(bridge, /mountVisualBlocks/);
assert.match(bridge, /visualBlocks: prepared\.visualBlocks/);
assert.match(html, /height: 100dvh/);
assert.match(html, /env\(safe-area-inset-bottom\)/);
assert.doesNotMatch(html, /(?:height|min-height|max-height): 1024px/);
assert.match(bridge, /speakIfEnabled/);
assert.match(bridge, /speechSynthesis/);
assert.match(bridge, /renderLocalMemory/);
assert.match(bridge, /Custom MCP registration is managed by the AURORA Worker configuration/);
assert.match(bridge, /MutationObserver/);
assert.match(bridge, /profile: \{ assistantStyle: style, language \}/);
assert.match(chat, /Respond in the language associated with locale/);
assert.match(workerConfig, /AURORA_ALLOWED_ORIGIN/);
assert.match(workerConfig, /https:\/\/aurora\.pages\.dev/);
assert.match(envGuide, /VITE_AURORA_API_BASE_URL/);

console.log('AURORA Stitch integration checks passed: chat, providers, research, voice, preferences, local history and truthful capability states.');
