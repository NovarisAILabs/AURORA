# AURORA Cloudflare API

This directory contains the Cloudflare Workers full-stack host: it serves the
built Vite/React AURORA application as static assets and handles `/api/*` plus
`/health` through the same Worker origin. The migration is deliberately staged:
the Worker can serve migrated routes while forwarding other `/api/*` requests
to the existing HTTPS legacy API.

## Current migration state

Stages 1–6 are implemented at code/configuration level. Stage 7 validates the
frontend, Android feature-parity contracts, the complete AURORA core regression
suite, Worker route contracts, and the Wrangler bundle. These checks do **not**
mean the production API has moved. The Worker has not been deployed. The
intended web deployment serves both the frontend and API from one Cloudflare
origin; Android remains on its current backend until the Worker is deployed and
verified.

Implemented route groups:

- `GET /health` and `GET /`: Worker health and migration metadata.
- Compatibility aliases `/api/health`, `/api/public-config`, and `/api/models`: preserve the existing Vercel rewrite paths while dispatching to the Worker's metadata handlers.
- `GET /api/meta?handler=health|public-config|models`: safe integration metadata, public Supabase sign-in configuration, and optional Gemini model listing.
- `GET|POST /api/search` and `GET|POST /api/research`: Exa MCP search, DuckDuckGo fallback, and optional Cloudflare Browser Run page reading.
- `GET /api/admin`: verifies the signed-in administrator against `ADMIN_EMAIL_ALLOWLIST` and reports configured provider presence without exposing secrets.
- `POST /api/admin-execute`: administrator-only live provider diagnostics for Groq, OpenRouter, and Gemini; responses redact likely credentials and provider URLs.
- `POST /api/v1/chat`: authenticated versioned chat alias with the legacy 1–20 message and 6,000-character validation contract, routed to the Worker chat engine.
- `GET /api/providers`: credential-safe provider catalogue, model choices, configuration status and supported tasks. `POST /api/chat`: text chat with task-aware provider routing and fallback, including validated PDF/image/audio-video attachments, adaptive voice-intelligence instructions, turn-taking guidance, teaching modes, and Core task planning.
- `GET|POST /api/voicetext`: compatibility alias for persistent VoiceText job creation, section processing, and status retrieval. It uses the same Supabase caller verification and server-only VoiceText token as `/api/voicetext-transcribe`.
- `GET /api/auth/user`: verifies the caller's Supabase bearer token.
- `GET|POST|PATCH|DELETE /api/data/{table}`: caller-token PostgREST proxy. Supabase Row Level Security remains the authorization boundary; no service-role key is used.
- `POST /api/admin-code` and `POST /api/admin?handler=code`: administrator-only Worker code editor. It restricts edits to three allowlisted source files, checks exact unique patch targets against full file contents, creates an isolated `aurora-executor/*` branch, and opens a review PR. It never merges or deploys.
- Routes with explicit credential-readiness fallback may still use `LEGACY_API_ORIGIN` until their required Worker secrets are configured. Unknown `/api/*` paths also use the fixed-origin HTTPS fallback.


## External model providers and chat workspaces

The server-side registry supports Groq, OpenRouter, Google Gemini, OpenAI, Anthropic Claude, and xAI Grok. Configure only the providers intended for use as Cloudflare Worker secrets:

| Provider | Worker secret | Optional model override |
| --- | --- | --- |
| Groq | `GROQ_API_KEY` | `GROQ_MODEL`, `GROQ_VISION_MODEL` |
| OpenRouter | `OPENROUTER_API_KEY` | `OPENROUTER_MODEL` |
| Gemini | `GEMINI_API_KEY` | `GEMINI_MODEL` |
| OpenAI | `OPENAI_API_KEY` | `OPENAI_MODEL` |
| Anthropic Claude | `ANTHROPIC_API_KEY` | `ANTHROPIC_MODEL` |
| xAI Grok | `XAI_API_KEY` | `XAI_MODEL` |

Never put provider credentials in Vite variables, browser code, Android assets, repository files, or chat messages. A provider without a configured secret is excluded from routing. Configured means a secret exists, not that the upstream service is currently healthy. Provider APIs may have separate usage charges, so configure spending controls with the provider before enabling paid API access.

OpenAI uses its chat completions API, Claude uses the Anthropic Messages API, xAI uses its current Responses API with request storage disabled, Gemini uses generateContent, and Groq/OpenRouter retain their existing adapters. Task compatibility is enforced before a provider is attempted. xAI is currently text-only in this adapter; unsupported task types are not advertised.

The Models & Workspaces panel is integrated into the main chat. AURORA Auto is the default. Manual provider/model selection is request-scoped, and each provider selection opens its own locally persisted conversation thread. Microsoft 365 / Graph is shown separately as an integration ecosystem; a Microsoft OAuth connector is not yet implemented and no Copilot model connection is claimed.

## Unified provider gateway and model registry

The chat Worker now uses one server-side provider registry as the source of truth
for provider identity, endpoint, default model, optional vision model, credentials,
and supported task types. The registry includes Groq, OpenRouter, Google Gemini, OpenAI, Anthropic Claude, and xAI Grok. Provider secrets remain Cloudflare Worker secrets and are never
returned to the client.

The gateway filters providers by task compatibility before attempting a request: text, image, PDF/document, and audio/video. It honours an explicitly requested compatible provider/model, otherwise uses task intent and complexity to rank configured providers, then falls back through compatible providers. Model defaults can be overridden with GROQ_MODEL, GROQ_VISION_MODEL, OPENROUTER_MODEL, GEMINI_MODEL, OPENAI_MODEL, ANTHROPIC_MODEL, and XAI_MODEL Worker variables.

The web chat now exposes a Models & Workspaces panel. AURORA Auto is the default; a user can select a configured provider and a registry-listed model. Manual overrides apply only to that request and do not mutate shared automatic preferences. Provider credentials, upstream access, model entitlements, and task compatibility still determine actual availability.

The provider registry contract is checked by npm run test:contracts through
scripts/test-provider-registry.mjs.


## Intelligent model routing and provider catalogue

The chat Worker now runs a task-aware router before calling an upstream model. It classifies the request intent (coding, research, analysis, learning, writing, or general), estimates low/medium/high complexity from explicit request signals, and combines that with the attachment task to choose an ordered list of configured, compatible providers. The first provider is attempted first; failures and timeouts fall through to the remaining compatible providers.

Clients may pass `preferredProvider` and/or `preferredModel` in the chat request for an explicit override. Overrides are validated against configured providers, task compatibility, and the model IDs exposed by the registry. Unsupported or unavailable overrides return HTTP 400 rather than silently selecting another model. Without an override, routing remains automatic.

`GET /api/providers` returns a credential-safe provider catalogue containing provider IDs, labels, configured/readiness state, supported task types, and registry model choices. It never returns API keys. A configured status means credentials exist; it is not an upstream uptime probe. Successful chat responses include routing mode, intent, complexity, task, attempted providers, and the provider's successful status. Failed requests include per-provider status diagnostics without credential material.

This endpoint and request contract provide the backend foundation for the future in-app model picker and provider workspaces. The current change does not yet add those UI surfaces.

## Private server-side Agent Factory

The Adaptive Agent Factory is an administrator-only Cloudflare service. Its
drafts, evaluations, publication records, audit events, and privacy-safe
outcome categories live in the `AURORA_AGENT_FACTORY` Durable Object; they are
not stored in a public user's browser workspace.

- `GET|POST /api/admin/agent-factory`: re-verifies the Supabase bearer token
  and administrator email allowlist on every request. Supports overview,
  AI-generated or manual drafts, evaluation, revision, publication, retirement,
  and daily review.
- `GET /api/agents/catalog`: exposes only agents explicitly published by an
  administrator. Drafts, evaluations, review notes, and audit records stay
  private.
- `POST /api/agents/outcome`: accepts only an authenticated user's explicit
  helpful / needs-improvement signal and a bounded agent category. It stores
  no prompt, transcript, user ID, or message content.
- Cloudflare Cron runs the aggregate review daily at 03:00 UTC. It can create
  unpublished draft proposals from repeated failure/correction patterns; it
  cannot publish, grant permissions, or execute generated code.
- AI profile generation uses server-only Groq or OpenRouter credentials. If
  neither is configured, manual draft creation remains available.

Publishing and retirement require a fresh administrator approval. A published
profile is routed to an existing bounded specialist role; generated profiles
do not gain arbitrary tools, permissions, code execution, or unattended
external-action rights. Full end-to-end task execution still depends on each
trusted connector and its own approval contract.

## Local development and validation

Requires Node.js 22.

```sh
# From the repository root
npm install
npm run typecheck
npm run build
npm run android:check
npm run test:core

# Then from cloudflare/aurora-api
npm install
npm run typecheck
npm run test:contracts
npm run test:smoke-contracts
npm run test:preflight
npx wrangler deploy --dry-run
```

The CI workflow runs the complete frontend typecheck/build, Android feature
parity contract, AURORA core regression suite, Worker typecheck and endpoint
contracts, deployed-smoke input contracts, static release preflight, and
Wrangler dry-run. It does not deploy.

The static deployment preflight checks the Worker config, required source files,
validation commands, and release-safety documentation. It does not inspect
remote Cloudflare secrets, authenticate, deploy, or authorize client switching.

The Worker publishes `../../dist` through Cloudflare Workers Static Assets.
The `/` page and SPA navigation fallback are served from Cloudflare, while
`/api/*` and `/health` execute in the Worker. Same-origin browser API calls
are explicitly allowed.

A successful local test and dry-run demonstrate local route behavior and bundle
validity only. They do not prove live Supabase RLS policy correctness, external
provider availability, full Vercel response parity, DNS-level SSRF protection,
production monitoring, or production traffic behavior.

## Deployed Worker smoke check

After deployment, run this read-only check from the Worker directory:

```sh
AURORA_WORKER_URL=https://aurora-api.<your-workers-subdomain>.workers.dev npm run test:deployed
```

Optionally set `AURORA_SMOKE_ORIGIN` to the exact web origin whose CORS access
should be checked. The script verifies the hosted SPA shell, built JavaScript
asset, SPA navigation fallback, health and metadata aliases, and preflight
responses for Admin code editing, VoiceText, and versioned chat. It keeps
client switching blocked and does not mark RLS, legacy parity, or rollback as
verified. It never sends provider credentials or user data.

## Worker configuration

Configure Worker variables/secrets only in the Cloudflare dashboard or with
Wrangler secrets. Never commit secret values. Existing GitHub Actions secrets
are consumed by the manual deployment workflow; runtime application secrets
must also exist in the Cloudflare Worker environment.

Required Worker runtime configuration:

- `LEGACY_API_ORIGIN`: bare HTTPS origin for the current legacy API.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or supported compatibility variables).
- At least one of `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `XAI_API_KEY` for chat.
- `AURORA_ALLOWED_ORIGIN`: exact additional web origins when required.

Optional integrations include Upstash, Exa MCP, Cloudflare Browser Run,
ElevenLabs, and the repository-scoped GitHub token used by the Admin code
editor. Do not add a Supabase service-role key to this Worker data bridge.
Requests must carry the signed-in user's bearer token so Supabase RLS applies.

## Release gates — not yet completed

1. Run the manual Cloudflare deployment workflow only after review and explicit
   deployment approval.
2. Confirm the deployed health and metadata endpoints and exercise each route
   using non-sensitive test accounts and records.
3. Verify actual Supabase tables, grants, and RLS policies in the Supabase
   project. This repository does not create or modify the schema or policies.
4. Compare representative legacy and Worker request/response behavior,
   including attachments, voice, provider failures, and un-migrated routes.
5. Test rollback to the existing Vercel API and observe error rates before
   increasing traffic.
6. Only after these checks, set `VITE_AURORA_API_BASE_URL` to the bare HTTPS
   Worker origin for Android builds via the GitHub Actions repository variable.

Keep `VITE_AURORA_API_BASE_URL` blank for Android until the Worker is deployed
and verified. Do not retire the Vercel API as part of this draft migration.

## Health endpoint release gates

The Worker health response deliberately reports `safeToSwitchClients: false`.
It exposes whether the legacy fallback, chat provider, and Supabase bridge are
configured, but keeps live verification gates false until proven against the
deployed services: `rowLevelSecurityVerified`, `legacyParityVerified`, and
`rollbackVerified`. Forwarding a caller's Supabase JWT is the intended
RLS-preserving design; it is not proof that every real table has RLS enabled
and correctly configured.

Research URL validation rejects common private/reserved IP literals and
localhost-style names. It does not perform DNS resolution or guarantee that a
public hostname cannot resolve to a private address or redirect there. Treat
the page-reader as a constrained optional integration, not a complete SSRF
security boundary; do not enable it for production until Cloudflare egress and
redirect protections have been independently verified.

## Protected GitHub Actions deployment

After this migration branch has been reviewed and merged into the default
branch, the **Deploy AURORA to Cloudflare** workflow can be started manually.
It requires the operator to select `DEPLOY` and provide the exact HTTPS
`workers.dev` origin for the post-deployment smoke test. Selecting `NO`
performs no deployment.

The workflow uses the existing GitHub Actions repository secrets
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The Cloudflare API token
should be scoped to the least-privilege Workers Scripts Edit permission. It builds the frontend,
runs the static preflight, deploys the combined static-assets and Worker
bundle, then checks the supplied live origin. It does not set Worker runtime
secrets, change Android's API origin, switch production DNS, merge pull
requests, or retire the existing Vercel fallback. Configure required Worker
runtime variables/secrets in Cloudflare before expecting chat, Supabase, or
legacy-proxy routes to work.

The workflow is manual-only and is not a production deployment authorization
by itself. Run it only after the migration PR is reviewed and the Cloudflare
runtime configuration is ready.

## Migrated authenticated voice endpoint

The `POST /api/voice` route runs in the Cloudflare Worker. It preserves the
legacy request fields, verifies the caller's Supabase access token before
contacting ElevenLabs, and returns MPEG audio on success. Configure the
Supabase URL, anon key, and ElevenLabs API key as Worker runtime secrets.

## Free-first image-generation and editing engine

The authenticated `POST /api/media-generate` Worker endpoint supports text-to-image
generation, reference-image editing, prompt enhancement, and distinct variations.
It routes to Cloudflare Workers AI `@cf/black-forest-labs/flux-2-klein-9b` first,
with Gemini Nano Banana (`gemini-3.1-flash-image`) available only when
`GEMINI_IMAGE_FREE_TIER_ENABLED=true` is explicitly set after verifying that
the Google project is eligible for free-tier image inference. This guard prevents
an existing Gemini key from silently triggering potentially billable image calls.

Cloudflare Workers AI is configured by the `AI` binding in `wrangler.jsonc`.
The Cloudflare model supports text-to-image and up to four reference images for
editing; reference-image constraints are model-specific. Gemini accepts image
and text inputs through the Interactions API. The endpoint validates caller
Supabase sessions, prompts, reference-image types and payload sizes, returns
base64 image data, and never saves user images automatically.

Provider fallback is free-only. If no eligible free provider is configured or
all free quotas are exhausted, the endpoint returns a clear error instead of
switching to a paid provider. Generated images remain in the client until the
user explicitly downloads or saves them.
## Free-first federated image and media search

`GET /api/media-search?q=...` searches a free-first provider pool in parallel:
Openverse, NASA Image and Video Library, Library of Congress, Wikimedia
Commons, and Internet Archive. Image queries can also include Brave, Pexels,
and Unsplash when their optional Worker secrets are configured. Video queries
use Wikimedia Commons and Internet Archive. A failed provider does not block
successful providers; the response includes a safe `failedProviders` list.

The free providers do not require AURORA users to create accounts or supply
API keys. Openverse supports anonymous requests within its published rate and
pagination limits. NASA's Image and Video Library and the Library of Congress
publish public APIs without API-key authentication. All public sources remain
subject to availability, rate limits, attribution requirements, item-level
rights statements, and their respective terms. NASA and Library of Congress
collections may contain third-party material, so do not assume every result
is automatically public domain.

Optional paid/credentialed providers remain supported but are not required:

- `BRAVE_SEARCH_API_KEY`
- `PEXELS_API_KEY`
- `UNSPLASH_ACCESS_KEY`

Keep these optional values as Cloudflare Worker secrets only; never add them
to frontend variables or source control. Results preserve source pages,
attribution, and available licence metadata. Check each item's rights and
usage terms before reuse or publication.

Inspect the provider catalogue with `GET /api/media-search?mode=providers`.
It reports availability booleans only and never exposes secrets. The
`strategy` field identifies the active `free-first` behavior.

### AURORA Media CLI

From the repository root:

```sh
npm run aurora:media -- help
npm run aurora:media -- providers
npm run aurora:media -- doctor
npm run aurora:media -- search "solar system"
npm run aurora:media -- search "Nigerian traditional architecture" --limit 8
npm run aurora:media -- search "Apollo missions" --type video
```

Set `AURORA_WORKER_URL` to use another Worker origin, or pass `--url`.
The CLI supports `providers`, `search`, `doctor`, `--type`, `--limit`,
and `--json`. It never accepts or prints provider secrets. The default
Worker URL points to AURORA's production API.

## Live Supabase authentication and RLS verification

The Worker already verifies the caller's access token at `/api/auth/user`
and forwards that same caller JWT to PostgREST at `/api/data/{table}`. It
never substitutes a service-role key. To prove the behavior against real
policies, this repository includes a disposable test table and a two-user
integration probe:

1. Run `supabase/aurora_rls_probe.sql` once in the existing Supabase project's
   SQL Editor. This creates only `public.aurora_rls_probe`, grants table
   operations to authenticated users, and restricts every row to its
   `owner_id = auth.uid()`.
2. Create or use two separate, non-production Supabase test accounts and sign
   both in to obtain their access tokens. Do not commit tokens or paste them
   into chat.
3. For automatic CI verification, add GitHub Actions repository secrets
   `AURORA_RLS_TEST_USER_TOKEN` and `AURORA_RLS_TEST_OTHER_TOKEN`. The tokens
   must belong to different users. They are optional; when absent, CI reports
   the RLS probe as skipped rather than claiming it passed.
4. Run `AURORA_WORKER_URL=https://aurora-api.schoolershubit5.workers.dev npm run test:deployed`
   from this directory. The probe authenticates both users, checks owner
   insert/read, and verifies the second user cannot read, update, or delete
   the first user's row. It removes its temporary row afterward.

The probe tests this dedicated table only. It does not certify every
application table's policies, and it does not change the Worker's
`rowLevelSecurityVerified` release gate or authorize switching clients.


## Supabase Auth on the production Worker

The production Worker is `aurora-api`. The project URL is configured as the non-secret Wrangler variable `SUPABASE_URL` in `wrangler.jsonc`. The public anon/publishable key must be stored as a Worker secret; never use the Supabase `service_role` key.

In Cloudflare Dashboard:
1. Open **Workers & Pages** and select **aurora-api**.
2. Open **Settings → Variables and Secrets**.
3. Add `SUPABASE_ANON_KEY` as a **Secret** using the project's anon/publishable key.
4. Save and deploy the Worker, then check `/api/health`. Supabase should report `supabaseConfigured: true`, `supabaseConnectivity: "reachable"`, and `supabaseAuth: true`.
5. Refresh AURORA after the production health check passes.

Do not put the key in source control, `wrangler.jsonc`, or frontend build-time variables. The Worker exposes only the public anon key through its existing public-config endpoint; database access must remain protected by Supabase Row Level Security.


### Stages 5–6: provider readiness and live image verification

The health endpoints expose a safe `imageGeneration` diagnostic: Cloudflare AI
binding presence, Gemini key presence, the explicit Gemini free-tier switch, and
which providers are eligible for an attempt. This is configuration reporting,
not a claim that a provider is healthy or that quota remains. Provider quota
balances are not exposed or inferred.

Run the local image contract suite with `npm run test:image-generation`.
After deployment, set `AURORA_WORKER_URL` to the bare HTTPS Worker origin and
run `npm run test:image-generation:deployed`. Without a token, the deployed
smoke test verifies health, metadata, and that unauthenticated image requests
are rejected before provider use. To perform one real generation, additionally
set `AURORA_IMAGE_SMOKE_TOKEN` to a valid short-lived Supabase access token
for a test account. The script validates the returned image bytes and MIME
type. It never prints or stores the token.

Reference-edit smoke testing is opt-in: set `AURORA_IMAGE_SMOKE_EDIT=true`
only when you intentionally want a second provider request using the generated
test image as a reference. These live requests may consume the configured
Cloudflare Workers AI free allocation. Gemini remains disabled unless the
project's image-model free-tier eligibility is independently confirmed and
`GEMINI_IMAGE_FREE_TIER_ENABLED=true` is explicitly set. No paid fallback is
available.
