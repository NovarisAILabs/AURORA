# Per-user OAuth connections

The first provider adapter is GitHub OAuth. Each AURORA account authorizes its own GitHub identity; AURORA does not share one owner's GitHub session with other users.

## Worker secrets required

- `SUPABASE_SERVICE_ROLE_KEY`: service-role key used only inside the Cloudflare Worker for the private OAuth tables. Never expose it to browser/mobile code.
- `AURORA_INTEGRATION_ENCRYPTION_KEY`: base64-encoded 32-byte key used for AES-256-GCM token encryption.
- `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET`: GitHub OAuth App credentials.

Register this callback URL in the GitHub OAuth App:

```
https://aurora-api.schoolershubit5.workers.dev/api/integrations/oauth/callback
```

Apply migration `202612090001_aurora_oauth_connections.sql` to the AURORA Supabase project before enabling the flow.

## Routes

- `GET /api/integrations/oauth/start?provider=github` — requires the signed-in user's Supabase bearer token; redirects to GitHub using one-time state and PKCE.
- `GET /api/integrations/oauth/callback` — validates and consumes one-time state, exchanges the code, fetches the GitHub account identity, encrypts the token, and stores it for the initiating user.
- `GET /api/integrations/connections` — requires the user's bearer token and returns connection metadata only.
- `DELETE /api/integrations/connections/github` — deletes that user's stored connection.

The access token is never returned to the client. Initial GitHub scopes are identity-only (`read:user user:email`); repository access is not silently requested. A later GitHub App installation can add repository permissions with a separate consent screen.
