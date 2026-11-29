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
assert.match(chat, /configuredProviders\(env\)/, 'chat must use registry configuration');
assert.match(chat, /compatibleProviders\(configured,task\)/, 'chat must use registry task compatibility');
assert.match(chat, /orderProviders\(compatible,preferred\)/, 'chat must use registry fallback ordering');
assert.match(chat, /resolveProviderModel\(env,provider/, 'chat must resolve models through registry');
assert.match(chat, /providerEndpoint\(provider\)/, 'chat must resolve endpoints through registry');
assert.doesNotMatch(chat, /const PROVIDERS=\[/, 'chat must not keep a duplicate provider list');

console.log('AURORA provider registry contracts passed.');
