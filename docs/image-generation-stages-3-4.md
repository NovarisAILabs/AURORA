# AURORA image generation — Stages 3 and 4

## Stage 3: image management

- Generated results remain transient until the user explicitly saves them.
- Explicitly saved PNG, JPEG and WebP images are stored in the browser/device IndexedDB database `aurora-image-library`.
- Creative Studio provides a saved-image gallery, full-screen preview, download and delete actions.
- Image metadata records the prompt, provider, model, operation, creation date and estimated encoded size.
- Deletion removes the saved record from the local IndexedDB store. No remote image library or automatic cloud upload is introduced.
- A local daily activity counter records successful generation requests by provider. It is informational only: it is not a live Cloudflare or Gemini quota meter.

## Stage 4: AURORA integration and reliability

- Creative Studio can hand the current generated image to the active AURORA chat as an image preview.
- The Worker endpoint continues to require an authenticated Supabase access token.
- Cloudflare Workers AI is attempted first. Gemini is eligible only when `GEMINI_IMAGE_FREE_TIER_ENABLED=true` is deliberately configured after confirming the exact project's free-tier eligibility.
- No paid provider is used as a fallback. Provider exhaustion is surfaced as a clear error rather than silently billing the user.
- The same workspace is available in the web app and Capacitor Android shell; CI covers frontend build, Android parity, native compilation and the image-generation contracts.

## Local verification

Run:

```sh
npm run test:aurora-image-stages-3-4
npm run test:aurora-stage11
npm run build
npm run android:check
```

The generation counter is not a provider quota API. Cloudflare and Google quota balances must be read from their respective account dashboards; this client feature never guesses them.
