interface CreativeEnv {
  [key: string]: string | undefined;
  SUPABASE_URL?: string; VITE_SUPABASE_URL?: string; VITE_SUPABASE_API?: string;
  SUPABASE_ANON_KEY?: string; VITE_SUPABASE_ANON_KEY?: string;
  GEMINI_API_KEY?: string;
  ELEVENLABS_API_KEY?: string; ELEVENLAB_API_KEY?: string;
  ELEVENLABS_VOICE_ID?: string; ELEVENLAB_VOICE_ID?: string;
  ELEVENLABS_JESSICA_VOICE_ID?: string; ELEVENLABS_BELLA_VOICE_ID?: string;
  ELEVENLABS_LAURA_VOICE_ID?: string; ELEVENLABS_LUCIAN_VOICE_ID?: string;
  RUNWAY_API_KEY?: string; AURORA_ALLOWED_ORIGIN?: string;
}
function cors(request: Request, env: CreativeEnv, methods: string): Headers {
  const origin = request.headers.get("Origin") || "";
  const configured = (env.AURORA_ALLOWED_ORIGIN || "").split(",").map(v => v.trim().replace(/\/+$/, "")).filter(Boolean);
  const allowed = new Set(["https://localhost", "http://localhost", "capacitor://localhost", "ionic://localhost", "https://aurora-ten-gold.vercel.app", ...configured]);
  let preview = false;
  try { const u = new URL(origin); preview = u.protocol === "https:" && /^aurora-[a-z0-9-]+-smart-bm\.vercel\.app$/i.test(u.hostname); } catch {}
  const headers = new Headers({ "Vary": "Origin", "Access-Control-Allow-Methods": methods, "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info", "Access-Control-Max-Age": "86400", "Cache-Control": "no-store" });
  if (origin && (origin === new URL(request.url).origin || allowed.has(origin) || preview)) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}
function json(body: unknown, headers: Headers, status = 200): Response {
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}
function supabaseConfig(env: CreativeEnv) {
  const url = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || env.VITE_SUPABASE_API || "").trim().replace(/\/$/, "").replace(/\/(?:rest\/v1|auth\/v1)$/i, "");
  return { url, anon: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || "" };
}
async function requireUser(request: Request, env: CreativeEnv, headers: Headers): Promise<Response | null> {
  const { url, anon } = supabaseConfig(env);
  if (!url || !anon) return json({ error: "AURORA account authentication is not configured on the Worker.", code: "AUTH_UNAVAILABLE" }, headers, 503);
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+([^\s]+)$/i)?.[1] || "";
  if (!token) return json({ error: "Sign in to use Creative Studio.", code: "AUTH_REQUIRED" }, headers, 401);
  try {
    const response = await fetch(url + "/auth/v1/user", { headers: { apikey: anon, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(9000) });
    if (!response.ok) return json({ error: "Your AURORA sign-in session is invalid or expired.", code: "AUTH_REQUIRED" }, headers, 401);
  } catch { return json({ error: "AURORA could not verify your account session.", code: "AUTH_UNAVAILABLE" }, headers, 502); }
  return null;
}
function accountReady(env: CreativeEnv): boolean {
  const { url, anon } = supabaseConfig(env);
  return Boolean(url && anon);
}
export async function handleCreativeCapabilities(request: Request, env: CreativeEnv): Promise<Response> {
  const headers = cors(request, env, "GET, OPTIONS"), origin = request.headers.get("Origin") || "";
  if (origin && !headers.has("Access-Control-Allow-Origin")) return json({ error: "Origin not allowed." }, headers, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return json({ error: "Use GET." }, headers, 405);
  const auth = accountReady(env);
  const image = auth && Boolean(env.GEMINI_API_KEY);
  const voiceKey = Boolean(env.ELEVENLABS_API_KEY || env.ELEVENLAB_API_KEY);
  const voiceId = Boolean(env.ELEVENLABS_VOICE_ID || env.ELEVENLAB_VOICE_ID || env.ELEVENLABS_JESSICA_VOICE_ID || env.ELEVENLABS_BELLA_VOICE_ID || env.ELEVENLABS_LAURA_VOICE_ID || env.ELEVENLABS_LUCIAN_VOICE_ID);
  const voiceover = auth && voiceKey && voiceId;
  const music = auth && voiceKey;
  const video = auth && Boolean(env.RUNWAY_API_KEY);
  return json({
    service: "AURORA Creative Production",
    credentialValuesExposed: false,
    accountServiceReady: auth,
    capabilities: {
      image: { ready: image, status: image ? "configured" : "credentials-needed", provider: "Gemini" },
      design: { ready: image, status: image ? "configured" : "credentials-needed", provider: "Gemini image generation" },
      voiceover: { ready: voiceover, status: voiceover ? "configured" : "credentials-needed", provider: "ElevenLabs" },
      music: { ready: music, status: music ? "configured" : "credentials-needed", provider: "ElevenLabs Music v2.5" },
      video: { ready: video, status: video ? "configured" : "credentials-needed", provider: "Runway" }
    }
  }, headers);
}
export async function handleCreativeGenerate(request: Request, env: CreativeEnv): Promise<Response> {
  const headers = cors(request, env, "POST, OPTIONS"), origin = request.headers.get("Origin") || "";
  if (origin && !headers.has("Access-Control-Allow-Origin")) return json({ error: "Origin not allowed." }, headers, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") { headers.set("Allow", "POST, OPTIONS"); return json({ error: "Use POST." }, headers, 405); }
  const authError = await requireUser(request, env, headers);
  if (authError) return authError;
  if (Number(request.headers.get("Content-Length") || 0) > 12000) return json({ error: "Creative request is too large." }, headers, 413);
  let body: any;
  try { body = await request.json(); } catch { return json({ error: "Send a valid JSON creative request." }, headers, 400); }
  const kind = typeof body?.kind === "string" ? body.kind : "";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (kind === "video") {
    if (!env.RUNWAY_API_KEY) return json({ error: "Video generation is not configured. Add RUNWAY_API_KEY as a Worker secret.", code: "VIDEO_PROVIDER_NOT_CONFIGURED" }, headers, 503);
    if (prompt.length < 8 || prompt.length > 1000) return json({ error: "Describe the video in 8 to 1,000 characters." }, headers, 400);
    const duration = Number(body.duration);
    if (![5, 10].includes(duration)) return json({ error: "Choose a 5- or 10-second video." }, headers, 400);
    const ratio = body.aspectRatio === "9:16" ? "720:1280" : "1280:720";
    try {
      const upstream = await fetch("https://api.dev.runwayml.com/v1/text_to_video", {
        method: "POST",
        headers: { Authorization: "Bearer " + env.RUNWAY_API_KEY, "X-Runway-Version": "2024-11-06", "Content-Type": "application/json" },
        body: JSON.stringify({ model: "seedance2_5", promptText: prompt, ratio, duration }),
        signal: AbortSignal.timeout(25000)
      });
      const data: any = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return json({ error: upstream.status === 429 ? "Runway is busy or the account usage limit was reached." : "Runway could not start this video. Check model access, account credits and request settings.", code: "VIDEO_PROVIDER_ERROR" }, headers, upstream.status === 429 ? 429 : 502);
      const taskId = typeof data.id === "string" ? data.id : "";
      if (!/^[0-9a-f-]{36}$/i.test(taskId)) return json({ error: "Runway returned an invalid video task identifier." }, headers, 502);
      return json({ kind: "video", provider: "runway", taskId, status: data.status || "PENDING", saved: false }, headers, 202);
    } catch (error: any) {
      return json({ error: error?.name === "TimeoutError" ? "Runway did not respond in time. Check task history before retrying to avoid duplicate charges." : "AURORA could not reach Runway.", code: "VIDEO_PROVIDER_NETWORK_ERROR" }, headers, 502);
    }
  }
  if (kind === "music") {
    const key = env.ELEVENLABS_API_KEY || env.ELEVENLAB_API_KEY || "";
    if (!key) return json({ error: "Music generation is not configured. Add ELEVENLABS_API_KEY as a Worker secret.", code: "MUSIC_PROVIDER_NOT_CONFIGURED" }, headers, 503);
    if (prompt.length < 8 || prompt.length > 4100) return json({ error: "Describe the music in 8 to 4,100 characters." }, headers, 400);
    const duration = Number(body.duration);
    if (!Number.isInteger(duration) || duration < 3 || duration > 600) return json({ error: "Music duration must be between 3 and 600 seconds." }, headers, 400);
    try {
      const upstream = await fetch("https://api.elevenlabs.io/v1/music?output_format=mp3_48000_192", {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ prompt, music_length_ms: duration * 1000, model_id: "music_v2_5", force_instrumental: body.instrumental === true }),
        signal: AbortSignal.timeout(120000)
      });
      if (!upstream.ok) return json({ error: upstream.status === 429 ? "ElevenLabs Music usage is currently limited. Try again later." : "ElevenLabs Music could not generate this track. Check API access, subscription and quota.", code: "MUSIC_PROVIDER_ERROR" }, headers, upstream.status === 429 ? 429 : 502);
      const audio = await upstream.arrayBuffer();
      if (!audio.byteLength || audio.byteLength > 25 * 1024 * 1024) return json({ error: "The music provider returned an empty or oversized audio file." }, headers, 502);
      headers.set("Content-Type", "audio/mpeg");
      headers.set("Content-Disposition", 'attachment; filename="aurora-generated-music.mp3"');
      headers.set("X-AURORA-PROVIDER", "elevenlabs-music-v2.5");
      headers.set("Content-Length", String(audio.byteLength));
      return new Response(audio, { status: 200, headers });
    } catch (error: any) {
      return json({ error: error?.name === "TimeoutError" ? "Music generation took too long. Try a shorter track." : "AURORA could not reach the music provider.", code: "MUSIC_PROVIDER_NETWORK_ERROR" }, headers, 502);
    }
  }
  return json({ error: "Choose video or music generation." }, headers, 400);
}
export async function handleCreativeVideoTask(request: Request, env: CreativeEnv, download = false): Promise<Response> {
  const headers = cors(request, env, "GET, OPTIONS"), origin = request.headers.get("Origin") || "";
  if (origin && !headers.has("Access-Control-Allow-Origin")) return json({ error: "Origin not allowed." }, headers, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") { headers.set("Allow", "GET, OPTIONS"); return json({ error: "Use GET." }, headers, 405); }
  const authError = await requireUser(request, env, headers);
  if (authError) return authError;
  if (!env.RUNWAY_API_KEY) return json({ error: "Video generation is not configured. Add RUNWAY_API_KEY as a Worker secret." }, headers, 503);
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "A valid video task ID is required." }, headers, 400);
  try {
    const upstream = await fetch("https://api.dev.runwayml.com/v1/tasks/" + encodeURIComponent(id), {
      headers: { Authorization: "Bearer " + env.RUNWAY_API_KEY, "X-Runway-Version": "2024-11-06" },
      signal: AbortSignal.timeout(15000)
    });
    const task: any = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return json({ error: upstream.status === 404 ? "The video task was not found or is no longer available." : "Could not retrieve the Runway video task." }, headers, upstream.status === 404 ? 404 : 502);
    if (!download) {
      return json({ taskId: id, status: task.status || "UNKNOWN", failure: task.failure || null, downloadReady: task.status === "SUCCEEDED" && Array.isArray(task.output) && typeof task.output[0] === "string" }, headers);
    }
    if (task.status !== "SUCCEEDED" || !Array.isArray(task.output) || typeof task.output[0] !== "string") return json({ error: "The video is not ready to download yet." }, headers, 409);
    const outputUrl = new URL(task.output[0]);
    if (outputUrl.protocol !== "https:" || !/cloudfront\.net$/i.test(outputUrl.hostname)) return json({ error: "Runway returned an unsupported video download location." }, headers, 502);
    const media = await fetch(outputUrl.toString(), { signal: AbortSignal.timeout(90000), redirect: "error" });
    if (!media.ok || !media.body) return json({ error: "Could not retrieve the generated video file." }, headers, 502);
    headers.set("Content-Type", "video/mp4");
    headers.set("Content-Disposition", 'attachment; filename="aurora-generated-video.mp4"');
    const length = Number(media.headers.get("Content-Length") || 0);
    if (length > 0) headers.set("Content-Length", String(length));
    return new Response(media.body, { status: 200, headers });
  } catch (error: any) {
    return json({ error: error?.name === "TimeoutError" ? "Runway task retrieval timed out. Try again." : "AURORA could not retrieve the video task.", code: "VIDEO_TASK_NETWORK_ERROR" }, headers, 502);
  }
}
