import cors from "../lib/cors.cjs";
import { searchAuroraWeb } from "./search.js";
import auroraMcp from "../lib/aurora-mcp.cjs";
const { runAuroraMcpResearch } = auroraMcp;
const { applyAuroraCors } = cors;
import aiProvider from "../lib/ai-provider.cjs";
const { getPreferredProvider, setPreferredProvider, providerOrder } = aiProvider;
import auroraCore from "../lib/aurora-core.cjs";
const { createTaskPlan, buildCoreInstructions } = auroraCore;
import { buildVoiceIntelligenceInstructions } from "../src/core/aurora-voice-intelligence.js";

async function chatHandler(req, res) {
  if (applyAuroraCors(req, res, "POST, OPTIONS")) return;
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Use POST." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || !Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 20) {
    return res.status(400).json({ error: "Send 1 to 20 messages." });
  }

  // Accept both standard chat content and legacy text-shaped history records.
  body.messages = body.messages.map(message => {
    if (!message || typeof message !== "object" || Array.isArray(message)) return message;
    const role = message.role === "model" ? "assistant" : message.role;
    const content = typeof message.content === "string" ? message.content : typeof message.text === "string" ? message.text : message.content;
    return { ...message, role, content };
  });

  const contents = [];
  for (const m of body.messages) {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim() || m.content.length > 6000) {
      return res.status(400).json({ error: "Each message needs role user/assistant and non-empty content of at most 6000 characters." });
    }
    const parts = [{ text: m.content }];
    if (m.role === "user" && m.document && typeof m.document === "object") {
      const mimeType = typeof m.document.mimeType === "string" ? m.document.mimeType : "";
      const data = typeof m.document.data === "string" ? m.document.data : "";
      if (mimeType !== "application/pdf" || !data || data.length > 9000000 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
        return res.status(400).json({ error: "PDF must be a valid document under the upload limit." });
      }
      parts.push({ inlineData: { mimeType, data } });
    }
    if (m.role === "user" && m.image && typeof m.image === "object") {
      const mimeType = typeof m.image.mimeType === "string" ? m.image.mimeType : "";
      const data = typeof m.image.data === "string" ? m.image.data : "";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType) || !data || data.length > 4500000 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
        return res.status(400).json({ error: "Image must be a supported JPEG, PNG, or WebP file under the upload limit." });
      }
      parts.push({ inlineData: { mimeType, data } });
    }
    if (m.role === "user" && m.media && typeof m.media === "object") {
      const mimeType = typeof m.media.mimeType === "string" ? m.media.mimeType : "";
      const data = typeof m.media.data === "string" ? m.media.data : "";
      const supportedMedia = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/webm", "audio/ogg", "video/mp4"];
      if (!supportedMedia.includes(mimeType) || !data || data.length > 3600000 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
        return res.status(400).json({ error: "Audio/video must be a supported MP3, MP4, WAV, WebM or OGG file under the 2.5 MB upload limit." });
      }
      parts.push({ inlineData: { mimeType, data } });
    }
    contents.push({ role: m.role === "assistant" ? "model" : "user", parts });
  }

