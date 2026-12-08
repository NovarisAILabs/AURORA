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

The Worker endpoint `GET /api/creative-capabilities` reports only boolean readiness and public provider labels. It never returns secret values.

## Not yet activated

Video and music generation are not represented as live generation in this release. Their planner, project persistence and capability-status contracts are present, but provider adapters, job polling, result delivery, cancellation and media export still need to be implemented before credentials can activate those modes. Do not add a video/music key and assume generation will work until the matching adapter exists.

## User consent and data handling

- Image and voiceover prompts are sent only after the user activates their generation button.
- Generated image/audio results are previewed and downloaded only after user action.
- Production briefs are saved to the selected project only after the user selects the save action.
- Provider credentials remain server-side.
