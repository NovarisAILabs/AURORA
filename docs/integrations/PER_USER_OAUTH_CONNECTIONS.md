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

The access token is never returned to the client. GitHub requests identity-only scopes (`read:user user:email`); repository access is not silently requested. Google requests OpenID identity, Drive file access limited to files created/opened with AURORA (`drive.file`), read-only Calendar access, and owned-calendar event management (`calendar.events.owned`). Broader Drive access is intentionally not requested. Users who connected before Calendar event writing was added must reconnect Google to grant the new permission. Google access and refresh tokens are encrypted before storage. 

## Google Workspace action API

All routes below require the signed-in AURORA user's Supabase bearer token. The Worker selects the Google token by both the authenticated user ID and provider; provider tokens never leave the Worker.

- `POST /api/integrations/google/drive/search` — search the user's app-authorized Drive files.
- `GET /api/integrations/google/drive/files/:fileId/content` — read Google Docs as text, Sheets as CSV, and supported text files. Other file types return metadata and a clear unsupported-reader note.
- `POST /api/integrations/google/drive/files` — create a plain-text file. The request must include `confirmed: true`; the AURORA Action Engine sends this only after its approval gate.
- `PATCH /api/integrations/google/drive/files/:fileId/content` — replace the contents of an existing supported text file after approval. AURORA checks the existing file type first and currently permits plain text, Markdown, CSV and tab-separated text. Google Docs and Sheets are readable/exportable, but direct in-place editing of those native formats is not enabled yet.
- `GET /api/integrations/google/calendar/events` — list events from the primary calendar within a validated time range.
- `POST /api/integrations/google/calendar/events` — create an event after explicit Action Engine approval.
- `PATCH /api/integrations/google/calendar/events/:eventId` — update supported event fields after approval.
- `DELETE /api/integrations/google/calendar/events/:eventId` — delete an event after approval.

The shared AURORA Action Engine registers `google.drive.search`, `google.drive.read_file`, `google.drive.create_text_file`, `google.drive.update_text_file`, `google.calendar.list_events`, `google.calendar.create_event`, `google.calendar.update_event`, and `google.calendar.delete_event`. Read operations are read-only capabilities. File creation, file updates and calendar mutations require an Action Engine approval. Calendar write access is restricted to calendars owned by the signed-in Google account; the initial action adapter currently targets the primary calendar.

Google access tokens are refreshed server-side when near expiry. Refresh tokens and access tokens remain encrypted in Supabase and are never returned to the browser.
