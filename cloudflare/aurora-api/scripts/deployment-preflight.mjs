import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

function stripJsoncComments(source) {
  let output = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (inString) {
      output += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; output += char; continue; }
    if (char === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      output += '\n';
      continue;
    }
    if (char === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i++;
      continue;
    }
    output += char;
  }
  return output;
}

const configText = await readFile(resolve(root, 'wrangler.jsonc'), 'utf8');
const config = JSON.parse(stripJsoncComments(configText));
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const readme = await readFile(resolve(root, 'README.md'), 'utf8');
const deployWorkflow = await readFile(resolve(root, '../../.github/workflows/deploy-aurora-cloudflare.yml'), 'utf8');
const validationWorkflow = await readFile(resolve(root, '../../.github/workflows/aurora-cloudflare-api.yml'), 'utf8');
const frontendPackage = JSON.parse(await readFile(resolve(root, '../../package.json'), 'utf8'));
const frontendDist = resolve(root, '../../dist/index.html');

const requiredFiles = [
  'src/index.ts',
  'src/agent-factory.ts',
  'scripts/test-agent-factory-contracts.mjs',
  'src/research.ts',
  'src/chat.ts',
  'src/data.ts',
  'src/voice.ts',
  'src/media.ts',
  'src/voices.ts',
  'src/weather.ts',
  'src/voicetext.ts',
  'src/media-search.ts',
  'scripts/test-worker-contracts.mjs',
  'scripts/test-deployed-worker.mjs'
];
for (const file of requiredFiles) {
  assert.equal(await exists(resolve(root, file)), true, 'Required deployment file is missing: ' + file);
}

assert.equal(config.name, 'aurora-api', 'Unexpected Worker name');
assert.equal(config.main, 'src/index.ts', 'Unexpected Worker entry point');
assert.match(config.compatibility_date || '', /^\d{4}-\d{2}-\d{2}$/, 'A valid compatibility_date is required');
assert.equal(config.workers_dev, true, 'workers.dev must remain enabled for the staged rollout');
assert.equal(config.observability?.enabled, true, 'Worker observability must remain enabled');
assert.ok(config.durable_objects?.bindings?.some(binding => binding.name === 'AURORA_AGENT_FACTORY' && binding.class_name === 'AuroraAgentFactoryDurableObject'), 'Server Agent Factory Durable Object binding is required');
assert.ok(config.migrations?.some(migration => migration.new_sqlite_classes?.includes('AuroraAgentFactoryDurableObject')), 'Server Agent Factory Durable Object migration is required');
assert.ok(config.triggers?.crons?.includes('0 3 * * *'), 'Daily Agent Factory cron trigger is required');
assert.equal(config.assets?.directory, '../../dist', 'Worker must publish the Vite dist directory');
assert.equal(config.assets?.binding, 'ASSETS', 'Worker static asset binding is required');
assert.equal(config.assets?.not_found_handling, 'none', 'Worker must control missing-asset and SPA fallback handling');
assert.ok(config.assets?.run_worker_first?.includes('/*'), 'All requests must reach the Worker for explicit asset and SPA routing');
for (const name of ['typecheck', 'build', 'android:check', 'test:core']) {
  assert.equal(typeof frontendPackage.scripts?.[name], 'string', 'Missing root validation script: ' + name);
}
for (const required of ['npm run typecheck', 'npm run build', 'npm run android:check', 'npm run test:core', 'npm run test:contracts', 'npm run test:smoke-contracts', 'npx wrangler deploy --dry-run']) {
  assert.ok(validationWorkflow.includes(required), 'Cloudflare validation workflow is missing required check: ' + required);
}
assert.equal(await exists(frontendDist), true, 'Run the root Vite build before deployment preflight');
const builtHtml = await readFile(frontendDist, 'utf8');
const scriptRefs = [...builtHtml.matchAll(/<script\\b[^>]*src=["']([^"']+)["'][^>]*>/gi)].map(match => match[1]);
const stylesheetRefs = [...builtHtml.matchAll(/<link\\b[^>]*href=["']([^"']+\\.css(?:\\?[^"']*)?)["'][^>]*>/gi)].map(match => match[1]);
const hasInlineRuntime = /<script\\b(?![^>]*\\bsrc=)[^>]*>[\\s\\S]*?\\S[\\s\\S]*?<\\/script>/i.test(builtHtml);
const hasInlineStyles = /<style\\b[^>]*>[\\s\\S]*?\\S[\\s\\S]*?<\\/style>/i.test(builtHtml);
assert.ok(scriptRefs.length > 0 || hasInlineRuntime, 'Built app shell must contain a runtime script');
assert.ok(stylesheetRefs.length > 0 || hasInlineStyles, 'Built app shell must contain styles');

for (const asset of [...scriptRefs, ...stylesheetRefs]) {
  // CDN assets are intentionally hosted outside dist; only local build assets belong here.
  if (asset.startsWith('http://') || asset.startsWith('https://') || asset.startsWith('//') || asset.startsWith('data:') || asset.startsWith('blob:')) continue;
  const assetPath = asset.split('?')[0].replace(/^\\/+/, '');
  assert.equal(await exists(resolve(root, '../../dist', assetPath)), true, 'Built app asset is missing from dist: ' + assetPath);
}

assert.equal(config.vars?.AURORA_BACKEND_STAGE, 'stage-7-release-validation',
  'Worker stage marker is missing or unexpected');

for (const name of ['typecheck', 'test:contracts', 'test:smoke-contracts', 'test:deployed', 'deploy', 'test:preflight']) {
  assert.equal(typeof pkg.scripts?.[name], 'string', 'Missing npm script: ' + name);
}

assert.ok(!/SUPABASE_SERVICE_ROLE/i.test(configText),
  'Do not put a Supabase service-role credential in wrangler.jsonc');
assert.match(readme, /Worker has not been deployed/i,
  'README must state that the Worker is not yet deployed');
assert.match(readme, /Keep \`VITE_AURORA_API_BASE_URL\` blank/i,
  'README must keep client switching blocked until release gates pass');
assert.match(readme, /least-privilege Workers Scripts Edit/i,
  'README must document the separate least-privilege deployment credential');

for (const required of [
  'workflow_dispatch:',
  'pull_request:',
  'types:',
  '- closed',
  "github.event.pull_request.merged == true",
  "github.ref == 'refs/heads/main'",
  'secrets.CLOUDFLARE_API_TOKEN',
  'secrets.CLOUDFLARE_ACCOUNT_ID',
  'Missing CLOUDFLARE_API_TOKEN GitHub Secret',
  'Missing CLOUDFLARE_ACCOUNT_ID GitHub Secret',
  'endsWith(".workers.dev")',
  'wrangler deploy --config wrangler.jsonc',
  'npm run test:deployed'
]) {
  assert.ok(deployWorkflow.includes(required), 'Cloudflare deployment workflow is missing required release control: ' + required);
}
assert.ok(deployWorkflow.includes('github.event_name == \'workflow_dispatch\''),
  'Manual fallback must be restricted to workflow dispatch');
assert.ok(deployWorkflow.indexOf('Validate deployment credentials and target') < deployWorkflow.indexOf('Deploy frontend and API Worker together'),
  'Deployment credentials and target must be validated before publishing');
assert.ok(!deployWorkflow.includes('confirm_deploy'),
  'Automatic deployment must not retain the obsolete confirmation input');

console.log('AURORA deployment preflight passed: Worker API config, Cloudflare static hosting, built SPA output, required source files, validation scripts, and release-safety documentation are present.');
console.log('This is a static preflight only. It does not inspect Cloudflare account secrets, authenticate, deploy, or authorize client switching.');
