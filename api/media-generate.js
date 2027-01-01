import cors from "../lib/cors.cjs";
import auth from "../lib/supabase-auth.cjs";
const { applyAuroraCors } = cors;
const { verifySupabaseUser } = auth;

const ASPECT_RATIOS = new Set(["1:1", "16:9", "9:16", "4:3", "3:4"]);
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_IMAGE_BASE64 = 8_000_000;

function enhancePrompt(prompt, variation) {
  const clean = prompt.replace(/[\t ]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const varied = variation ? clean + "\nCreate a clearly distinct creative variation while preserving the core subject and intent." : clean;
  return varied + "\nVisual direction: create a polished, high-detail image with intentional composition, coherent perspective, natural lighting, balanced colour, refined textures, and clean visual hierarchy. Preserve the requested subject and avoid unrequested text or objects.";
}

function extractImage(result) {
  let image = result?.output_image;
  if (!image?.data && Array.isArray(result?.steps)) {
    for (const step of result.steps) {
      const block = (step?.content || []).find(item => item?.type === "image" && typeof item.data === "string");
      if (block) { image = { data: block.data, mime_type: block.mime_type }; break; }
    }
  }
  const data = typeof image?.data === "string" ? image.data : "";
  const mimeType = typeof image?.mime_type === "string" ? image.mime_type : "image/png";
  return data && data.length <= 14000000 && /^[A-Za-z0-9+/=]+$/.test(data) && IMAGE_TYPES.has(mimeType)
    ? { data, mimeType } : null;
}

export default async function handler(req, res) {
  if (applyAuroraCors(req, res, "POST, OPTIONS")) return;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Vary", "Origin, Authorization");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Use POST." });
  }

  const authResult = await verifySupabaseUser(req);
  if (!authResult.ok) return res.status(authResult.status).json({ error: authResult.error, code: "AUTH_REQUIRED" });

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const aspectRatio = ASPECT_RATIOS.has(body?.aspectRatio) ? body.aspectRatio : "1:1";
  const references = Array.isArray(body?.referenceImages) ? body.referenceImages : body?.referenceImage ? [body.referenceImage] : [];
  if (prompt.length < 8 || prompt.length > 1800) {
    return res.status(400).json({ error: "Describe the image in 8 to 1800 characters." });
  }
  if (references.length > 4 || references.some(image => !image || typeof image.data !== "string" ||
      image.data.length > MAX_IMAGE_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(image.data) || !IMAGE_TYPES.has(image.mimeType))) {
    return res.status(400).json({ error: "Provide up to four valid PNG, JPEG or WebP reference images within the supported size limit." });
  }

  // Legacy Vercel route is Gemini-only. Keep it disabled unless the project
  // owner has verified that this exact image model is eligible for free use.
  if (process.env.GEMINI_IMAGE_FREE_TIER_ENABLED !== "true") {
    return res.status(503).json({
      error: "Gemini image generation is disabled until free-tier eligibility is confirmed. Use the Cloudflare image engine for free-first generation.",
      code: "GEMINI_FREE_TIER_NOT_CONFIRMED"
    });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "Image generation is not configured. Add the Gemini API key on the server to enable it." });

  try {
    const input = references.map(image => ({ type: "image", mime_type: image.mimeType, data: image.data }));
    input.push({ type: "text", text: enhancePrompt(prompt, body?.variation === true) });
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image",
        input: references.length ? input : enhancePrompt(prompt, body?.variation === true),
        response_format: { type: "image", mime_type: "image/png", aspect_ratio: aspectRatio, image_size: "1K" }
      }),
      signal: AbortSignal.timeout(90000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(response.status === 429 ? 429 : 502).json({
        error: response.status === 429 ? "The Gemini image quota is currently unavailable. Try again later." : "The Gemini image provider could not complete this request.",
        code: response.status === 429 ? "PROVIDER_RATE_LIMITED" : "IMAGE_PROVIDER_ERROR"
      });
    }
    const image = extractImage(result);
    if (!image) return res.status(502).json({ error: "The provider returned no supported image or the image exceeded the response limit." });
    return res.status(200).json({
      image, model: process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image",
      provider: "gemini", aspectRatio, operation: references.length ? "edit" : "generate",
      saved: false, freeOnly: true
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return res.status(504).json({
      error: timedOut ? "Image generation took too long. Try a shorter prompt or try again later." : "Image generation failed. Check the server connection and Gemini configuration.",
      code: timedOut ? "IMAGE_GENERATION_TIMEOUT" : "IMAGE_GENERATION_FAILED"
    });
  }
}
