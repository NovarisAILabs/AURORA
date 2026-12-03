const patterns = {
  code: /\x60{3}[\s\S]*?\x60{3}/,
  table: /^\s*\|.+\|\s*$/m,
  visual: /!\[[^\]]*\]\(https?:\/\/[^)]+\)|<aurora-artifact>/i,
  procedure: /^\s*(?:\d+[.)]|[-*])\s+/m,
  comparison: /\b(compare|comparison|difference between|versus|\bvs\.?\b)\b/i,
  education: /\b(explain|definition|meaning|how does|what is|lesson|topic|principle)\b/i
};

export function planAuroraOutput(content = "") {
  const text = String(content || "");
  const hasCode = patterns.code.test(text);
  const hasTable = patterns.table.test(text);
  const hasVisual = patterns.visual.test(text);
  const hasProcedure = patterns.procedure.test(text);
  const isComparison = patterns.comparison.test(text);
  const isEducational = patterns.education.test(text);
  const headings = (text.match(/^\s*#{1,4}\s+.+$/gm) || []).length;
  const paragraphs = text.split(/\n\s*\n/).filter(part => part.trim()).length;
  const kind = hasCode ? "code" : hasTable || isComparison ? "data" : hasVisual ? "visual" : hasProcedure ? "procedure" : isEducational ? "explanation" : "conversation";
  const layout = hasCode ? "code" : hasTable || isComparison ? "editorial" : hasVisual ? "visual" : hasProcedure ? "structured" : headings > 1 || paragraphs > 4 ? "editorial" : "conversation";
  const density = text.length > 2400 || headings > 3 || paragraphs > 7 ? "long" : text.length < 500 && headings === 0 ? "compact" : "balanced";
  return Object.freeze({ kind, layout, density, headings, paragraphs, features: Object.freeze({ hasCode, hasTable, hasVisual, hasProcedure, isComparison, isEducational }) });
}

export default planAuroraOutput;
