/**
 * AURORA Chat UI Response Algorithm.
 * Provider-independent: it converts assistant text + validated visual payloads
 * into a safe render plan owned by AURORA, never by a model vendor.
 */
import { normalizeAuroraVisualResponse } from "./aurora-visual-response-engine.js";
import { planAuroraOutput } from "./aurora-output-intelligence-engine.js";

const VISUAL_TYPES = new Set(["card","image","gallery","comparison","chart","table","diagram","timeline","expandable","source","metrics","status","checklist","flow","interactive","research","action","map","generative-ui"]);
const MAX_CANDIDATES = 12;

function tryVisualObject(source) {
  try {
    const value = JSON.parse(source);
    if (!value || typeof value !== "object" || Array.isArray(value) || !VISUAL_TYPES.has(String(value.type || "").toLowerCase())) return null;
    const normalized = normalizeAuroraVisualResponse({ text: "", ui: [value] });
    return normalized.blocks[0] || null;
  } catch { return null; }
}

/**
 * Recognizes provider-emitted JSON visual blocks, validates them against
 * AURORA's component protocol, removes only successfully parsed visual JSON,
 * and creates the final layout plan. Ordinary code and invalid JSON stay text.
 */
export function prepareAuroraChatUIResponse(content = "", visualBlocks = [], options = {}) {
  let text = String(content || "");
  const extracted = [];
  const ranges = [];
  const fenced = /\x60{3}(?:json)?\s*\n?([\s\S]*?)\x60{3}/gi;
  let match;
  while ((match = fenced.exec(text)) && extracted.length < MAX_CANDIDATES) {
    const block = tryVisualObject(match[1].trim());
    if (block) { extracted.push({ ...block, afterParagraph: text.slice(0, match.index).split(/\n\s*\n/).filter(Boolean).length }); ranges.push([match.index, match.index + match[0].length]); }
  }
  for (let i = ranges.length - 1; i >= 0; i--) text = text.slice(0, ranges[i][0]) + text.slice(ranges[i][1]);
  // Some providers emit bare JSON instead of a fenced block. Only extract a
  // balanced object whose top-level type belongs to AURORA's visual protocol.
  const bareRanges = [];
  let inString = false, escaped = false, depth = 0, start = -1;
  for (let i = 0; i < text.length && extracted.length < MAX_CANDIDATES; i++) {
    const ch = text[i];
    if (inString) { if (escaped) escaped = false; else if (ch === "\\") escaped = true; else if (ch === '"') inString = false; continue; }
    if (ch === '"') { inString = true; continue; }
    if (ch === "{" && depth === 0) {
      const tail = text.slice(i, i + 100);
      if (!/^\{\s*"type"\s*:\s*"/.test(tail)) continue;
      start = i; depth = 1; continue;
    }
    if (start >= 0) {
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          const block = tryVisualObject(text.slice(start, i + 1));
          if (block) { extracted.push({ ...block, afterParagraph: text.slice(0, start).split(/\n\s*\n/).filter(Boolean).length }); bareRanges.push([start, i + 1]); }
          start = -1;
        }
      }
    }
  }
  for (let i = bareRanges.length - 1; i >= 0; i--) text = text.slice(0, bareRanges[i][0]) + text.slice(bareRanges[i][1]);
  const supplied = normalizeAuroraVisualResponse({ text: "", ui: Array.isArray(visualBlocks) ? visualBlocks : [] }).blocks;
  const combined = [...supplied, ...extracted].slice(0, 40);
  // A provider may return a visual payload without its prose companion. Keep
  // the chat answer conversational by deriving a small, factual lead-in from
  // the validated block itself; never invent details or replace existing text.
  let companionTextAdded = false;
  if (!text.trim() && combined.length) {
    const primary = combined[0];
    const subject = String(primary.title || primary.address || primary.image?.alt || "").trim();
    const description = String(primary.description || "").trim();
    const lead = primary.type === "image" || primary.type === "gallery"
      ? "Here’s the visual result"
      : primary.type === "map"
        ? "Here’s the location result"
        : "Here’s a visual summary";
    text = lead + (subject ? " for " + subject : "") + "." + (description ? " " + description : "");
    companionTextAdded = true;
  }
  const outputPlan = planAuroraOutput(text, options);
  return Object.freeze({
    text,
    visualBlocks: Object.freeze(combined),
    outputPlan,
    diagnostics: Object.freeze({ extractedInlineVisuals: extracted.length, rejectedOrUnrecognizedJson: 0, companionTextAdded, protocolOwnedBy: "AURORA" })
  });
}
