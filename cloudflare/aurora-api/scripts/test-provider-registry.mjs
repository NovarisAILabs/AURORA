import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const registry = await readFile(new URL('../src/provider-registry.ts', import.meta.url), 'utf8');
const chat = await readFile(new URL('../src/chat.ts', import.meta.url), 'utf8');
const router = await readFile(new URL('../src/model-router.ts', import.meta.url), 'utf8');
const index = await readFile(new URL('../src/index.ts', import.meta.url), 'utf8');
const ui = await readFile(new URL('../../../src/components/ProviderWorkspace.jsx', import.meta.url), 'utf8');
const app = await readFile(new URL('../../../src/App.jsx', import.meta.url), 'utf8');

for (const provider of ['groq', 'openrouter', 'gemini', 'openai', 'anthropic', 'xai']) {
  assert.match(registry, new RegExp('id: "' + provider + '"'), provider + ' must be registered');
}
assert.match(registry, /OPENAI_API_KEY/, 'OpenAI credentials must be server-side');
assert.match(registry, /ANTHROPIC_API_KEY/, 'Anthropic credentials must be server-side');
assert.match(registry, /XAI_API_KEY/, 'xAI credentials must be server-side');
assert.match(registry, /tasks: \["text", "image", "document", "media"\]/, 'Gemini must declare multimodal tasks');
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
assert.match(router, /provider.models/, 'manual model validation must use registry choices');
assert.match(router, /export function providerCatalog/, 'router must expose a safe provider catalog');

assert.match(chat, /routeAuroraRequest\(/, 'chat must use the model router');
assert.match(chat, /preferredModel:text\(body.preferredModel/, 'chat must accept explicit model selection');
assert.match(chat, /provider==='openai'/, 'chat must call the OpenAI chat endpoint');
assert.match(chat, /provider==='xai'/, 'chat must call the xAI Responses API');
assert.match(registry, /api: "xai-responses"/, 'xAI must use the Responses API adapter');
assert.match(chat, /provider==='anthropic'/, 'chat must call the Anthropic Messages API');
assert.match(chat, /attemptedProviders/, 'chat must report provider fallback attempts');
assert.match(chat, /classifyProviderFailure/, 'provider failures must be classified into actionable diagnostics');
assert.match(chat, /authentication_or_permission/, 'authentication failures must be distinguishable from empty replies');
assert.match(chat, /billing_or_credits/, 'billing failures must be distinguishable from provider outages');
assert.match(chat, /retryable/, 'provider diagnostics must state whether retrying can help');
assert.match(chat, /model_or_endpoint/, 'model configuration failures must be actionable');
assert.match(index, /route === "providers"/, 'metadata must expose provider catalog');
assert.match(index, /url.pathname === "\/api\/providers"/, 'Worker must expose the providers endpoint');

assert.match(ui, /\/api\/providers/, 'provider workspace must read live server catalogue');
assert.match(ui, /NOT CONNECTED/, 'provider workspace must distinguish unconfigured providers');
assert.match(ui, /Microsoft ecosystem/, 'Microsoft must be represented as a separate integration ecosystem');
assert.doesNotMatch(app, /ProviderWorkspace/, "the retired main Chat page must not embed the provider workspace");
assert.match(app, /preferredModel/, 'main chat must send the selected model');
assert.match(app, /aurora-selected-model-provider/, 'provider choice must persist locally');
assert.doesNotMatch(chat, /const PROVIDERS=\[/, 'chat must not keep a duplicate provider list');

console.log('AURORA provider registry, adapters and server-side routing contracts passed; the retired Chat page no longer embeds provider controls.');
