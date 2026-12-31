type ImageAI = { run(model: string, input: any): Promise<any> };
interface MediaEnv {
  [key: string]: any;
  SUPABASE_URL?: string; VITE_SUPABASE_URL?: string; VITE_SUPABASE_API?: string;
  SUPABASE_ANON_KEY?: string; VITE_SUPABASE_ANON_KEY?: string;
  GEMINI_API_KEY?: string; GEMINI_IMAGE_FREE_TIER_ENABLED?: string;
  GEMINI_IMAGE_MODEL?: string; AI?: ImageAI; AURORA_ALLOWED_ORIGIN?: string;
}
const ASPECT_RATIOS = new Set(["1:1", "16:9", "9:16", "4:3", "3:4"]);
const MAX_PROMPT = 1800;
const MAX_IMAGE_BASE64 = 8_000_000;
const MAX_REQUEST_BYTES = 12_000_000;
const CLOUDFLARE_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
const GEMINI_DEFAULT_MODEL = "gemini-3.1-flash-image";
type ImageInput = { data: string; mimeType: string };
function cors(request: Request, env: MediaEnv): Headers {
  const origin = request.headers.get("Origin") || "";
  const configured = String(env.AURORA_ALLOWED_ORIGIN || "").split(",").map(v => v.trim().replace(/\/+$/, "")).filter(Boolean);
  const allowed = new Set(["https://localhost", "http://localhost", "capacitor://localhost", "ionic://localhost", "https://aurora-ten-gold.vercel.app", "https://aurora.pages.dev", ...configured]);
  let preview = false;
  try { const u = new URL(origin); preview = u.protocol === "https:" && /^aurora-[a-z0-9-]+-smart-bm\.vercel\.app$/i.test(u.hostname); } catch {}
  const headers = new Headers({ Vary: "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info", "Access-Control-Max-Age": "86400", "Cache-Control": "no-store" });
  if (origin && (origin === new URL(request.url).origin || allowed.has(origin) || preview)) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}
function json(body: unknown, headers: Headers, status = 200): Response {
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}
function supabaseConfig(env: MediaEnv): { url: string; anon: string } {
  const url = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || env.VITE_SUPABASE_API || "").trim().replace(/\/$/, "").replace(/\/(?:rest\/v1|auth\/v1)$/i, "");
  return { url, anon: String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || "") };
}
function isImageInput(value: any): value is ImageInput {
  return value && typeof value.data === "string" && value.data.length > 0 &&
    value.data.length <= MAX_IMAGE_BASE64 && /^[A-Za-z0-9+/=]+$/.test(value.data) &&
    ["image/png", "image/jpeg", "image/webp"].includes(value.mimeType);
}
function dimensions(ratio: string): { width: number; height: number } {
  const map: Record<string, { width: number; height: number }> = {
    "1:1": { width: 1024, height: 1024 }, "16:9": { width: 1536, height: 864 },
    "9:16": { width: 864, height: 1536 }, "4:3": { width: 1280, height: 960 },
    "3:4": { width: 960, height: 1280 }
  };
  return map[ratio] || map["1:1"];
}
function buildImagePrompt(prompt: string, enhance: boolean, variation: boolean): string {
  const clean = prompt.replace(/[\t ]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const varied = variation ? clean + "\nCreate a clearly distinct creative variation while preserving the core subject and intent." : clean;
  return enhance
    ? varied + "\nVisual direction: create a polished, high-detail image with intentional composition, coherent perspective, natural lighting, rich but balanced colour, refined textures, and clean visual hierarchy. Preserve the requested subject and avoid adding unrequested text or objects."
    : varied;
}
function detectImageMime(data: string): string | null {
  try {
    const bytes = Uint8Array.from(atob(data.slice(0, 64)), char => char.charCodeAt(0));
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  } catch {}
  return null;
}
function extractImage(result: any): ImageInput | null {
  let image = result?.output_image;
  if (!image?.data && Array.isArray(result?.steps)) {
    for (const step of result.steps) {
      const block = (step?.content || []).find((item: any) => item?.type === "image" && typeof item.data === "string");
      if (block) { image = { data: block.data, mime_type: block.mime_type }; break; }
    }
  }
  const data = typeof image?.data === "string" ? image.data : "";
  const detectedMime = data && data.length <= 14_000_000 && /^[A-Za-z0-9+/=]+$/.test(data) ? detectImageMime(data) : null;
  const declaredMime = typeof image?.mime_type === "string" ? image.mime_type : "";
  const mimeType = detectedMime || declaredMime;
  return data && data.length <= 14_000_000 && /^[A-Za-z0-9+/=]+$/.test(data) &&
    ["image/png", "image/jpeg", "image/webp"].includes(mimeType) &&
    (!detectedMime || !declaredMime || detectedMime === declaredMime)
    ? { data, mimeType } : null;
}
async function runGemini(env: MediaEnv, prompt: string, aspectRatio: string, references: ImageInput[]): Promise<{ image: ImageInput; model: string }> {
  if (!env.GEMINI_API_KEY || String(env.GEMINI_IMAGE_FREE_TIER_ENABLED).toLowerCase() !== "true") {
    throw new Error("Gemini image generation is not enabled for verified free-tier use.");
  }
  const input: any[] = references.map(image => ({ type: "image", mime_type: image.mimeType, data: image.data }));
  input.push({ type: "text", text: prompt });
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: String(env.GEMINI_IMAGE_MODEL || GEMINI_DEFAULT_MODEL),
      input: references.length ? input : prompt,
      response_format: { type: "image", mime_type: "image/png", aspect_ratio: aspectRatio, image_size: "1K" }
    }),
    signal: AbortSignal.timeout(90000)
  });
  const result: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: any = new Error(response.status === 429 ? "Gemini image quota is currently unavailable." : "Gemini image generation failed.");
    error.status = response.status;
    throw error;
  }
  const image = extractImage(result);
  if (!image) throw new Error("Gemini returned no supported image.");
  return { image, model: String(env.GEMINI_IMAGE_MODEL || GEMINI_DEFAULT_MODEL) };
}
async function runCloudflare(env: MediaEnv, prompt: string, aspectRatio: string, references: ImageInput[]): Promise<{ image: ImageInput; model: string }> {
  if (!env.AI) throw new Error("Cloudflare Workers AI binding is not configured.");
  const size = dimensions(aspectRatio);
  const form = new FormData();
  form.append("prompt", prompt);
  form.append("width", String(size.width));
  form.append("height", String(size.height));
  references.forEach((image, index) => {
    const bytes = Uint8Array.from(atob(image.data), char => char.charCodeAt(0));
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    form.append("input_image_" + index, new Blob([buffer], { type: image.mimeType }), "reference-" + index);
  });
  const serialized = new Response(form);
  const output: any = await env.AI.run(CLOUDFLARE_MODEL, {
    multipart: { body: serialized.body, contentType: serialized.headers.get("content-type") }
  });
  const data = typeof output?.image === "string" ? output.image : "";
  if (!data || data.length > 14_000_000 || !/^[A-Za-z0-9+/=]+$/.test(data)) throw new Error("Cloudflare returned no supported image.");
  return { image: { data, mimeType: "image/png" }, model: CLOUDFLARE_MODEL };
}
export async function handleMediaGenerate(request: Request, env: MediaEnv): Promise<Response> {
  const headers = cors(request, env), origin = request.headers.get("Origin") || "";
  if (origin && !headers.has("Access-Control-Allow-Origin")) return json({ error: "Origin not allowed." }, headers, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") { headers.set("Allow", "POST, OPTIONS"); return json({ error: "Use POST." }, headers, 405); }
  const { url, anon } = supabaseConfig(env);
  if (!url || !anon) return json({ error: "Supabase sign-in is not configured on the AURORA Worker." }, headers, 503);
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+([^\s]+)$/i)?.[1] || "";
  if (!token) return json({ error: "Sign in to generate or edit images.", code: "AUTH_REQUIRED" }, headers, 401);
  try {
    const verified = await fetch(url + "/auth/v1/user", { headers: { apikey: anon, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(9000) });
    if (!verified.ok) return json({ error: "Your sign-in session is invalid or expired. Please sign in again.", code: "AUTH_REQUIRED" }, headers, 401);
  } catch { return json({ error: "AURORA could not reach the sign-in service.", code: "AUTH_UNAVAILABLE" }, headers, 502); }
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_REQUEST_BYTES) return json({ error: "Image request is too large. Use reference images under 6 MB each." }, headers, 413);
  let body: any;
  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_REQUEST_BYTES) return json({ error: "Image request is too large. Use reference images under 6 MB each." }, headers, 413);
    body = JSON.parse(rawBody);
  } catch { return json({ error: "Send a valid JSON image request." }, headers, 400); }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const aspectRatio = ASPECT_RATIOS.has(body?.aspectRatio) ? body.aspectRatio : "1:1";
  const references: ImageInput[] = Array.isArray(body?.referenceImages) ? body.referenceImages : body?.referenceImage ? [body.referenceImage] : [];
  const provider = ["auto", "gemini", "cloudflare"].includes(body?.provider) ? body.provider : "auto";
  if (prompt.length < 8 || prompt.length > MAX_PROMPT) return json({ error: "Describe the image in 8 to 1800 characters." }, headers, 400);
  if (references.length > 4 || references.some(image => !isImageInput(image))) return json({ error: "Provide up to four valid PNG, JPEG or WebP reference images, each within the supported size limit." }, headers, 400);
  const enhancedPrompt = buildImagePrompt(prompt, body?.enhancePrompt !== false, body?.variation === true);
  const geminiEnabled = Boolean(env.GEMINI_API_KEY) && String(env.GEMINI_IMAGE_FREE_TIER_ENABLED).toLowerCase() === "true";
  const providers = provider === "gemini" ? ["gemini"] : provider === "cloudflare" ? ["cloudflare"] : ["cloudflare", "gemini"];
  const failures: string[] = [];
  for (const candidate of providers) {
    if (candidate === "cloudflare" && !env.AI) { failures.push("cloudflare:not_configured"); continue; }
    if (candidate === "gemini" && !geminiEnabled) { failures.push("gemini:not_enabled_for_free_tier"); continue; }
    try {
      const result = candidate === "gemini"
        ? await runGemini(env, enhancedPrompt, aspectRatio, references)
        : await runCloudflare(env, enhancedPrompt, aspectRatio, references);
      return json({
        image: result.image, model: result.model, provider: candidate,
        aspectRatio, operation: references.length ? "edit" : "generate",
        enhancedPrompt, saved: false, fallbackUsed: failures.length > 0,
        freeOnly: true
      }, headers);
    } catch (error: any) {
      failures.push(candidate + ":" + String(error?.status || error?.message || "failed").slice(0, 100));
    }
  }
  const onlyDisabled = failures.length > 0 && failures.every(item => item.includes("not_configured") || item.includes("not_enabled_for_free_tier"));
  return json({
    error: onlyDisabled
      ? "No free image provider is enabled. Configure the Cloudflare AI binding or explicitly enable Gemini only after confirming its free-tier eligibility."
      : "All enabled free image providers are temporarily unavailable or out of quota. Try again after the quota resets.",
    code: onlyDisabled ? "NO_FREE_IMAGE_PROVIDER" : "IMAGE_PROVIDERS_EXHAUSTED",
    failedProviders: failures, freeOnly: true
  }, headers, onlyDisabled ? 503 : 429);
}
