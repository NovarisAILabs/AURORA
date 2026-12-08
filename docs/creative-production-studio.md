# AURORA Creative Production Studio

The Creative Production Studio lives inside the existing Creative + Learning workspace. It provides:

- **Image creation:** uses the existing authenticated Gemini image-generation route.
- **Voiceovers:** uses the existing authenticated ElevenLabs text-to-speech route and returns an MP3 preview/download.
- **Video planning:** saves a production brief and scene-by-scene storyboard to the selected project. Video rendering is intentionally marked adapter-pending until a provider adapter is implemented.
- **Music planning:** saves mood, genre and arrangement notes to the selected project. Music rendering is intentionally marked adapter-pending until a provider adapter is implemented.
- **Design planning:** stores visual direction and can be paired with the existing image creator.
- **Project history:** prompts, narration and production briefs can be saved as revisioned project drafts.

## Server-side configuration

Never put provider credentials in browser code, app configuration files, commits, or client-visible environment variables.

| Capability | Required server configuration |
|---|---|
| Account authentication | `SUPABASE_URL`, `SUPABASE_ANON_KEY` |
| Image generation | `GEMINI_API_KEY` |
| Voiceover generation | `ELEVENLABS_API_KEY` and a supported voice ID such as `ELEVENLABS_VOICE_ID` or a named voice ID |
| Music generation | `ELEVENLABS_API_KEY` (Eleven Music v2.5 access) |
| Video generation | `RUNWAY_API_KEY` (Runway Dev API access) |

The Worker endpoint `GET /api/creative-capabilities` reports only boolean readiness and public provider labels. It never returns secret values.

## Not yet activated

Video and music generation adapters are implemented. Video uses Runway text-to-video task submission, status polling and a server-side download proxy. Music uses ElevenLabs Music v2.5 and returns MP3 audio for preview/download. These routes remain inactive until the account service and provider credentials are configured. Runway output URLs are not exposed to the client because they are temporary; AURORA proxies the completed output through an authenticated download route.

## User consent and data handling

- Image and voiceover prompts are sent only after the user activates their generation button.
- Generated image/audio results are previewed and downloaded only after user action.
- Production briefs are saved to the selected project only after the user selects the save action.
- Provider credentials remain server-side.
