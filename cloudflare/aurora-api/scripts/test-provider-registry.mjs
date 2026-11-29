import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const registry = await readFile(new URL('../src/provider-registry.ts', import.meta.url), 'utf8');
const chat = await readFile(new URL('../src/chat.ts', import.meta.url), 'utf8');
const router = await readFile(new URL('../src/model-router.ts', import.meta.url), 'utf8');
const index = await readFile(new URL('../src/index.ts', import.meta.url), 'utf8');

for (const provider of ['groq', 'openrouter', 'gemini']) {
  assert.match(registry, new RegExp('id: "' + provider + '"'), provider + ' must be registered');
}
assert.match(registry, /tasks: \["text", "image"\]/, 'Groq text/image capabilities must be explicit');
assert.match(registry, /tasks: \["text", "image", "document"\]/, 'OpenRouter document capability must be explicit');
assert.match(registry, /tasks: \["text", "image", "document", "media"\]/, 'Gemini media capability must be explicit');
assert.match(registry, /export function configuredProviders/, 'registry must detect configured providers');
assert.match(registry, /export function compatibleProviders/, 'registry must filter providers by task capability');
assert.match(registry, /export function orderProviders/, 'registry must provide deterministic preference/fallback order');
assert.match(registry, /export function resolveProviderModel/, 'registry must resolve configured/default models');
assert.match(registry, /export function providerEndpoint/, 'registry must own provider endpoints');

assert.match(router, /export function classifyAuroraIntent/, 'router must classify task intent');
assert.match(router, /export function estimateAuroraComplexity/, 'router must estimate request complexity');
assert.match(router, /export function routeAuroraRequest/, 'router must select a provider and model');
assert.match(router, /taskPriority\(intent, args.task, complexity\)/, 'routing must use task intent and complexity');
assert.match(router, /mode === "manual"/, 'router must support manual provider selection');
assert.match(router, /export function providerCatalog/, 'router must expose a safe provider catalog');
assert.match(chat, /routeAuroraRequest\(/, 'chat must use the model router');
assert.match(chat, /preferredModel:text\(body.preferredModel/, 'chat must accept explicit model selection');
assert.match(chat, /attemptedProviders/, 'chat must report provider fallback attempts');
assert.match(chat, /providerEndpoint\(provider\)/, 'chat must resolve provider endpoints through registry');
assert.match(index, /route === "providers"/, 'metadata must expose provider catalog');
assert.match(index, /url.pathname === "\/api\/providers"/, 'Worker must expose providers endpoint');
assert.doesNotMatch(chat, /const PROVIDERS=\[/, 'chat must not keep a duplicate provider list');

console.log('AURORA provider registry and intelligent model-router contracts passed.');
