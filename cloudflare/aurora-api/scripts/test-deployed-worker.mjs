import assert from 'node:assert/strict';

function parseBareHttpsOrigin(raw, variableName) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    console.error(`${variableName} must be a valid bare HTTPS origin.`);
    process.exit(2);
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash) {
    console.error(`${variableName} must be a bare HTTPS origin (no path, credentials, query, or fragment).`);
    process.exit(2);
  }
  return parsed;
}

const rawOrigin = (process.env.AURORA_WORKER_URL || '').trim();
if (!rawOrigin) {
  console.error('Set AURORA_WORKER_URL to the deployed Worker HTTPS origin.');
  process.exit(2);
}
const origin = parseBareHttpsOrigin(rawOrigin, 'AURORA_WORKER_URL');

const smokeOrigin = (process.env.AURORA_SMOKE_ORIGIN || '').trim();
if (smokeOrigin) parseBareHttpsOrigin(smokeOrigin, 'AURORA_SMOKE_ORIGIN');

const timeoutRaw = process.env.AURORA_SMOKE_TIMEOUT_MS || '10000';
const timeout = Number(timeoutRaw);
if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 60000) {
  console.error('AURORA_SMOKE_TIMEOUT_MS must be a whole number from 1000 to 60000.');
  process.exit(2);
}
const headers = {
  ...(smokeOrigin ? { Origin: smokeOrigin } : {}),
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache'
};

async function get(path) {
  const response = await fetch(new URL(path, origin), {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(timeout),
    redirect: 'manual'
  });
  const body = await response.json().catch(() => null);
  assert.equal(response.status, 200, `${path}: expected HTTP 200, received ${response.status}`);
  assert.ok(body && typeof body === 'object', `${path}: expected a JSON object`);
  return { response, body };
}

async function getText(path) {
  const response = await fetch(new URL(path, origin), {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(timeout),
    redirect: 'manual'
  });
  const body = await response.text();
  assert.equal(response.status, 200, `${path}: expected HTTP 200, received ${response.status}`);
  return { response, body };
}

async function getTextEventually(path, attempts = 8) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { return await getText(path); }
    catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) await new Promise(resolve => setTimeout(resolve, 750));
    }
  }
  throw lastError || new Error('Could not retrieve the asset after retries.');
}
async function options(path) {
  const response = await fetch(new URL(path, origin), {
    method: 'OPTIONS',
    headers,
    signal: AbortSignal.timeout(timeout),
    redirect: 'manual'
  });
  assert.equal(response.status, 204, `${path}: expected OPTIONS 204, received ${response.status}`);
  return response;
}

const { response: appResponse, body: appHtml } = await getText('/');
assert.ok((appResponse.headers.get('content-type') || '').includes('text/html'), 'Root must serve the AURORA SPA HTML');
assert.match(appHtml, /<(?:div|main|body)\b[^>]*\bid=["']root["']/i,
  'Root HTML must include the AURORA application mount point (React container or standalone Stitch shell)');
const shellCacheControl = appResponse.headers.get('cache-control') || '';
const shellIsNotFreshCached = /no-store|no-cache/i.test(shellCacheControl) ||
  (/max-age=0/i.test(shellCacheControl) && /must-revalidate/i.test(shellCacheControl));
assert.ok(shellIsNotFreshCached,
  `SPA shell must not remain fresh-cached across asset deployments; received Cache-Control: "${shellCacheControl}"`);
const cssAsset = [...appHtml.matchAll(/<link\\b[^>]*href=["']([^"']+\\.css(?:\\?[^"']*)?)["'][^>]*>/gi)]
  .map(match => match[1])
  .find(href => new URL(href, origin).origin === origin.origin);
if (cssAsset) {
  const cssAssetUrl = new URL(cssAsset, origin);
  cssAssetUrl.searchParams.set('__aurora_asset_probe', String(Date.now()));
  const { response: cssResponse, body: cssBody } = await getTextEventually(cssAssetUrl.toString());
  const cssContentType = cssResponse.headers.get('content-type') || '';
  assert.match(cssContentType, /text\/css/i,
    'Built app stylesheet ' + cssAssetUrl.pathname + ' must be served as CSS; received HTTP ' + cssResponse.status + ', content-type "' + cssContentType + '", body prefix: ' + cssBody.slice(0, 120));
  assert.ok(/\.aurora-artifact-card|\.aurora-orb-shell|\.flashcard-inner/.test(cssBody),
    'Built CSS must contain recognizable AURORA interface styles');
} else {
  const inlineCss = appHtml.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1] || '';
  assert.ok(inlineCss.length > 1000, 'Standalone Stitch shell must include its substantial inline stylesheet');
  assert.ok(/\.aurora-orb-shell|\.flashcard-inner/.test(inlineCss),
    'Inline Stitch stylesheet must contain recognizable AURORA interface styles');
}
const jsAsset = appHtml.match(/<script\b(?=[^>]*\btype=["']module["'])(?=[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["'])[^>]*>/i)?.[1]
  || [...appHtml.matchAll(/<script\b[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["'][^>]*>/gi)]
    .map(match => match[1])
    .find(src => new URL(src, origin).origin === origin.origin);
assert.ok(jsAsset, 'Root HTML must reference a local built JavaScript module');
const jsAssetUrl = new URL(jsAsset, origin);
jsAssetUrl.searchParams.set('__aurora_asset_probe', String(Date.now()));
// Retry briefly while the new hashed static asset propagates to Cloudflare edges.
const { response: jsResponse, body: jsBody } = await getTextEventually(jsAssetUrl.toString());
const jsContentType = jsResponse.headers.get('content-type') || '';
assert.match(jsContentType, /javascript|ecmascript/i,
  'Built app JavaScript ' + jsAssetUrl.pathname + ' must be served as JavaScript; received HTTP ' + jsContentType + ', body prefix: ' + jsBody.slice(0, 120));
const { response: spaResponse, body: spaHtml } = await getText('/__aurora_cloudflare_spa_probe__');
assert.ok((spaResponse.headers.get('content-type') || '').includes('text/html'), 'Unknown frontend paths must use SPA fallback');
assert.match(spaHtml, /<(?:div|main|body)\b[^>]*\bid=["']root["']/i,
  'SPA fallback must serve the AURORA application shell');

await options('/api/admin-code');
await options('/api/voicetext');
await options('/api/v1/chat');

const { body: health } = await get('/health');
assert.equal(health.ok, true, 'Worker health must report ok=true');
const { body: healthAlias } = await get('/api/health');
assert.equal(healthAlias.ok, true, 'Legacy /api/health alias must report ok=true');
assert.ok(Array.isArray(healthAlias.configuredProviders), 'Health alias must return configuredProviders');
assert.equal(healthAlias.integrations?.adminCodeEditing, healthAlias.integrations?.adminCodeEditing,
  'Admin code readiness must be exposed as a boolean');
assert.equal(typeof healthAlias.integrations?.adminCodeEditing, 'boolean',
  'Admin code readiness must be reported without exposing credentials');

assert.equal(health.platform, 'cloudflare-workers', 'Unexpected API platform');
assert.equal(health.safeToSwitchClients, false, 'Client switching must remain blocked until release gates are independently verified');
assert.equal(health.releaseGates?.rowLevelSecurityVerified, false, 'RLS must not be marked verified by a smoke test');
assert.equal(health.releaseGates?.legacyParityVerified, false, 'Legacy parity must not be marked verified by a smoke test');
assert.equal(health.releaseGates?.rollbackVerified, false, 'Rollback must not be marked verified by a smoke test');

const { response: metadataResponse, body: metadata } = await get('/api/meta?handler=health');
assert.equal(metadata.ok, true, 'Metadata health must report ok=true');
assert.ok(Array.isArray(metadata.configuredProviders), 'Metadata must return configuredProviders');
assert.ok(metadata.integrations && typeof metadata.integrations === 'object', 'Metadata must return integration status');
assert.equal(typeof metadata.integrations.supabaseConfigured, 'boolean',
  'Metadata must report whether Supabase credentials are configured');
assert.ok(['not_configured', 'reachable', 'unreachable'].includes(metadata.integrations.supabaseConnectivity),
  'Metadata must report a safe Supabase connectivity status');
assert.equal(metadata.integrations.supabaseAuth, metadata.integrations.supabaseConnectivity === 'reachable',
  'Supabase auth readiness must reflect the live connectivity probe');
if (smokeOrigin) {
  assert.equal(metadataResponse.headers.get('access-control-allow-origin'), smokeOrigin,
    'Configured smoke origin must be allowed by CORS');
}

console.log('AURORA deployed Worker smoke checks passed: SPA shell, local JavaScript, stylesheet (external or inline), SPA fallback, API aliases, admin/VoiceText route preflight, health, and metadata.');
console.log(`Platform: ${health.platform}`);
console.log(`Stage: ${health.stage || 'unknown'}`);
console.log(`Configured chat providers: ${metadata.configuredProviders.join(', ') || 'none'}`);
console.log(`Supabase connectivity: ${metadata.integrations.supabaseConnectivity}`);
console.log('Client switching remains blocked pending RLS, parity, rollback, and monitoring verification.');
