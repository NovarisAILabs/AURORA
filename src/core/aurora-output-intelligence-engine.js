import { composeAuroraResponse } from "./aurora-visual-response-engine.js";
const patterns = {
  code: /\x60{3}[\s\S]*?\x60{3}/,
  table: /^\s*\|.+\|\s*$/m,
  visual: /!\[[^\]]*\]\(https?:\/\/[^)]+\)|<aurora-artifact>|"type"\s*:\s*"(?:card|metrics|chart|flow|diagram|interactive|research|action|status|checklist)"/i,
  procedure: /^\s*(?:\d+[.)]|[-*])\s+/m,
  comparison: /\b(compare|comparison|difference between|versus|\bvs\.?\b)\b/i,
  education: /\b(explain|definition|meaning|how does|what is|lesson|topic|principle)\b/i
};
export function planAuroraOutput(content = "") {
  const text = String(content || "");
  const composition = composeAuroraResponse(text);
  const hasCode = patterns.code.test(text), hasTable = patterns.table.test(text), hasVisual = patterns.visual.test(text) || composition.strategy === "mixed";
  const hasProcedure = patterns.procedure.test(text), isComparison = patterns.comparison.test(text), isEducational = patterns.education.test(text);
  const headings = (text.match(/^\s*#{1,4}\s+.+$/gm) || []).length;
  const paragraphs = text.split(/\n\s*\n/).filter(part => part.trim()).length;
  const kind = hasCode ? "code" : hasVisual ? "visual" : hasTable || isComparison ? "data" : hasProcedure ? "procedure" : isEducational ? "explanation" : "conversation";
  const layout = hasCode ? "code" : hasVisual ? "visual" : hasTable || isComparison ? "editorial" : hasProcedure ? "structured" : headings > 1 || paragraphs > 4 ? "editorial" : "conversation";
  const density = text.length > 2400 || headings > 3 || paragraphs > 7 ? "long" : text.length < 500 && headings === 0 ? "compact" : "balanced";
  return Object.freeze({ kind, layout, density, headings, paragraphs, features: Object.freeze({ hasCode, hasTable, hasVisual, hasProcedure, isComparison, isEducational }), composition });
}
export default planAuroraOutput;
