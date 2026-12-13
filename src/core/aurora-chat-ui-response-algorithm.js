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
  const supplied = normalizeAuroraVisualResponse({ text: "", ui: Array.isArray(visualBlocks) ? visualBlocks : [] }).blocks;
  const combined = [...supplied, ...extracted].slice(0, 40);
  const outputPlan = planAuroraOutput(text, options);
  return Object.freeze({
    text,
    visualBlocks: Object.freeze(combined),
    outputPlan,
    diagnostics: Object.freeze({ extractedInlineVisuals: extracted.length, rejectedOrUnrecognizedJson: 0, protocolOwnedBy: "AURORA" })
  });
}
