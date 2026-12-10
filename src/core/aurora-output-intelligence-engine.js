/**
 * AURORA Output Intelligence & Visual Composition Planner.
 * Pure, deterministic presentation decisions. It never invents content or data.
 */
import { composeAuroraResponse } from "./aurora-visual-response-engine.js";

const patterns = {
  code: /\x60{3}[\s\S]*?\x60{3}/,
  table: /^\s*\|.+\|\s*$/m,
  visual: /!\[[^\]]*\]\(https?:\/\/[^)]+\)|<aurora-artifact>|"type"\s*:\s*"(?:card|metrics|chart|flow|diagram|interactive|research|action|status|checklist|image|gallery|comparison|table|timeline|expandable|source|generative-ui)"/i,
  procedure: /^\s*(?:\d+[.)]|[-*])\s+/m,
  comparison: /\b(compare|comparison|difference between|versus|\bvs\.?\b)\b/i,
  education: /\b(explain|definition|meaning|how does|what is|lesson|topic|principle|teach)\b/i,
  research: /\b(research|in-depth|comprehensive|global impact|industry analysis|market overview|case study)\b/i,
  timeline: /\b(history|evolution|timeline|founded|development|over time)\b/i,
  data: /\b(statistics|revenue|growth|market share|trend|dataset|figures|financial results)\b/i
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function countMatches(value, regex) { return (String(value).match(regex) || []).length; }
function inferSections(text) {
  const headings = [...text.matchAll(/^\s*(#{1,4})\s+(.+)$/gm)];
  return headings.slice(0, 32).map((match, index) => {
    const start = match.index + match[0].length;
    const end = headings[index + 1]?.index ?? text.length;
    const body = text.slice(start, end).trim();
    const heading = match[2].replace(/[*_\x60]/g, "").trim();
    const lower = (heading + " " + body.slice(0, 700)).toLowerCase();
    const kind = patterns.comparison.test(lower) ? "comparison"
      : patterns.data.test(lower) ? "data"
      : patterns.timeline.test(lower) ? "timeline"
      : patterns.education.test(lower) ? "explanation"
      : "editorial";
    return { heading, kind, paragraphCount: body.split(/\n\s*\n/).filter(Boolean).length, hasImage: /!\[[^\]]*\]\(https?:\/\/[^)]+\)/i.test(body), start };
  });
}
export function planAuroraOutput(content = "", options = {}) {
  const text = String(content || "");
  const composition = composeAuroraResponse(text, options);
  const hasCode = patterns.code.test(text);
  const hasTable = patterns.table.test(text);
  const hasVisual = patterns.visual.test(text) || composition.strategy === "mixed";
  const hasProcedure = patterns.procedure.test(text);
  const isComparison = patterns.comparison.test(text);
  const isEducational = patterns.education.test(text);
  const isResearch = patterns.research.test(text) || (text.length > 1800 && /^\s*#{1,3}\s+/m.test(text));
  const headings = countMatches(text, /^\s*#{1,4}\s+.+$/gm);
  const paragraphs = text.split(/\n\s*\n/).filter(part => part.trim()).length;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const sections = inferSections(text);
  const imageCount = composition.features.imageCount;
  const structuredBlockCount = countMatches(text, /"type"\s*:\s*"(?:card|metrics|chart|flow|diagram|interactive|research|action|status|checklist|image|gallery|comparison|table|timeline|expandable|source|generative-ui)"/gi);
  const kind = hasCode ? "code" : isResearch ? "research" : hasVisual ? "visual" : hasTable || isComparison ? "data" : hasProcedure ? "procedure" : isEducational ? "explanation" : "conversation";
  const layout = hasCode ? "code" : isResearch ? "research" : hasVisual ? "visual-editorial" : hasTable || isComparison ? "editorial" : hasProcedure ? "structured" : headings > 1 || paragraphs > 4 ? "editorial" : "conversation";
  const density = words > 420 || headings > 4 || paragraphs > 9 ? "long" : words < 70 && headings === 0 ? "compact" : "balanced";
  const profile = hasCode ? "workspace" : isComparison ? "comparison" : isResearch ? "research-brief" : isEducational ? "teaching" : hasProcedure ? "step-by-step" : "conversation";
  const visualBudget = clamp(Math.ceil(words / 260) + Math.ceil(headings / 3), 0, 8);
  const recommendations = Object.freeze({
    leadWithHero: isResearch && imageCount > 1,
    useBentoGallery: imageCount >= 3,
    useSideBySideComparison: isComparison,
    useTimeline: patterns.timeline.test(text),
    useDataVisualization: patterns.data.test(text) && hasTable,
    useSectionAnchors: headings >= 5,
    keepSimpleAnswersTextFirst: words < 90 && !hasVisual
  });
  return Object.freeze({
    kind, layout, density, profile, headings, paragraphs, words, sections: Object.freeze(sections),
    visualBudget, recommendations, composition,
    features: Object.freeze({
      hasCode, hasTable, hasVisual, hasProcedure, isComparison, isEducational, isResearch,
      imageCount, structuredBlockCount
    })
  });
}
export default planAuroraOutput;
