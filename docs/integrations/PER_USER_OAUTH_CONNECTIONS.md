# Per-user OAuth connections

AURORA supports per-user GitHub and Google OAuth connections. Each AURORA account authorizes its own provider identity; AURORA never shares one user's provider session with another user.

## Worker secrets required

- `SUPABASE_SERVICE_ROLE_KEY`: service-role key used only inside the Cloudflare Worker for the private OAuth tables. Never expose it to browser/mobile code.
- `AURORA_INTEGRATION_ENCRYPTION_KEY`: base64-encoded 32-byte key used for AES-256-GCM token encryption.
- `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`: GitHub OAuth App credentials.
- `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`: Google OAuth Web client credentials.

Register this callback URL in both the GitHub OAuth App and the Google Cloud OAuth Web client:

```
https://aurora-api.schoolershubit5.workers.dev/api/integrations/oauth/callback
```

Apply migrations `202612090001_aurora_oauth_connections.sql` and `202612090002_google_oauth_provider.sql` to the AURORA Supabase project before enabling the flow.

## Routes

- `POST /api/integrations/oauth/start` with `{ "provider": "github" }` or `{ "provider": "google" }` — requires the signed-in user's Supabase bearer token; returns a provider authorization URL using one-time state and PKCE.
- `GET /api/integrations/oauth/callback` — validates and consumes one-time state, exchanges the code, fetches the provider account identity, encrypts the token, and stores it for the initiating user.
- `GET /api/integrations/connections` — requires the user's bearer token and returns connection metadata only.
- `DELETE /api/integrations/connections/github` or `/api/integrations/connections/google` — revokes and deletes that user's provider connection.

The access token is never returned to the client. GitHub requests identity-only scopes (`read:user user:email`); repository access is not silently requested. Google requests OpenID identity, Drive file access limited to files created/opened with AURORA (`drive.file`), and read-only Calendar access. Calendar write access and broader Drive access are intentionally not requested. Google access and refresh tokens are encrypted before storage. The Worker exposes authenticated read-only endpoints: `GET /api/integrations/google/drive/files?q=...` (files made available to AURORA) and `GET /api/integrations/google/calendar/events?timeMin=...&timeMax=...`. Google access tokens are refreshed server-side when needed. AURORA's shared Action Engine registers `google.drive.search_files` and `google.calendar.list_events` so capability discovery can surface these actions. No create, update, delete, broad Drive, or Calendar-write operations are enabled. 
