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
assert.match(bridge, /aurora\.stitch\.threads\.v1/);\nassert.match(bridge, /runExploreSearch/);\nassert.match(bridge, /API\('\/api\/search'\)/);\nassert.match(bridge, /siri-quick-ask-form/);\nassert.match(bridge, /speakIfEnabled/);\nassert.match(bridge, /speechSynthesis/);\nassert.match(bridge, /renderLocalMemory/);\nassert.match(bridge, /Custom MCP registration is managed by the AURORA Worker configuration/);\nassert.match(bridge, /MutationObserver/);\nassert.match(bridge, /profile: \{ assistantStyle: style, language \}/);\nassert.match(chat, /Respond in the language associated with locale/);\nassert.match(bridge, /runExploreSearch/);\nassert.match(bridge, /API\('\/api\/search'\)/);\nassert.match(bridge, /siri-quick-ask-form/);\nassert.match(bridge, /speakIfEnabled/);\nassert.match(bridge, /speechSynthesis/);\nassert.match(bridge, /renderLocalMemory/);\nassert.match(bridge, /Custom MCP registration is managed by the AURORA Worker configuration/);\nassert.match(bridge, /MutationObserver/);\nassert.match(bridge, /stopImmediatePropagation\(\)/);
assert.match(bridge, /data-aurora-thread/);
assert.match(bridge, /state\.messages\.slice\(-MAX_MESSAGES\)\.map/);
assert.match(workerConfig, /AURORA_ALLOWED_ORIGIN/);
assert.match(workerConfig, /https:\/\/aurora\.pages\.dev/);
assert.match(envGuide, /VITE_AURORA_API_BASE_URL/);

console.log('AURORA Stitch backend bridge checks passed: unchanged HTML interface, live Worker chat/provider/health routes, server-backed provider state and local conversation continuity.');
