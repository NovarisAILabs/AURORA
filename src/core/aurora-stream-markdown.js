/**
 * Progressive, safe Markdown preparation for AURORA's streamed assistant output.
 * React renders text nodes (never model HTML); this module creates a small AST
 * and withholds syntactically incomplete trailing constructs until complete.
 */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const FENCE = String.fromCharCode(96).repeat(3);
export function repairStreamingMarkdown(input, { complete = false } = {}) {
  let source = String(input ?? "").replace(CONTROL_CHARS, "");
  if (complete) return source;
  const open = source.lastIndexOf("[");
  if (open >= 0) {
    const tail = source.slice(open);
    const looksLikeLink = /^!?\[[^\]\n]{0,240}\](?:\([^\n]*)?$/.test(tail) || /^!?\[[^\]\n]{0,240}$/.test(tail);
    const closeStart = tail.indexOf("](");
    const hasClose = closeStart >= 0 && tail.slice(closeStart + 2).includes(")");
    if (looksLikeLink && !hasClose) source = source.slice(0, open);
  }
  const lastLine = source.slice(source.lastIndexOf("\n") + 1);
  const doubleMarkers = (lastLine.match(/\*\*/g) || []).length;
  const singleMarkers = (lastLine.match(/(?<!\*)\*(?!\*)/g) || []).length;
  if (lastLine.endsWith("**") && doubleMarkers % 2 === 1) source = source.slice(0, -2);
  else if (lastLine.endsWith("*") && !lastLine.endsWith("**") && singleMarkers % 2 === 1) source = source.slice(0, -1);
  return source;
}
export function parseStreamingMarkdown(input, options = {}) {
  const source = repairStreamingMarkdown(input, options);
  const blocks = [];
  let paragraph = [], list = [], code = null;
  const flushParagraph = () => { if (paragraph.length) blocks.push({ type: "paragraph", text: paragraph.join("\n") }); paragraph = []; };
  const flushList = () => { if (list.length) blocks.push({ type: "list", items: list.slice() }); list = []; };
  for (const line of source.split("\n")) {
    const fenceMatch = line.match(/^\s*(...)([\w.+-]*)\s*$/);
    if (fenceMatch && fenceMatch[1] === FENCE) {
      flushParagraph(); flushList();
      if (code) { blocks.push({ type: "code", language: code.language, text: code.lines.join("\n"), complete: true }); code = null; }
      else code = { language: fenceMatch[2] || "", lines: [] };
      continue;
    }
    if (code) { code.lines.push(line); continue; }
    const trimmed = line.trim();
    if (!trimmed) { flushParagraph(); flushList(); continue; }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) { flushParagraph(); flushList(); blocks.push({ type: "heading", depth: heading[1].length, text: heading[2] }); continue; }
    const bullet = trimmed.match(/^[-*+]\s+(.+)$/), numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) { flushParagraph(); list.push({ ordered: Boolean(numbered), text: (bullet || numbered)[1] }); continue; }
    if (/^(---+|\*\*\*+|___+)$/.test(trimmed)) { flushParagraph(); flushList(); blocks.push({ type: "divider" }); continue; }
    if (/^>\s?/.test(trimmed)) { flushParagraph(); flushList(); blocks.push({ type: "quote", text: trimmed.replace(/^>\s?/, "") }); continue; }
    flushList(); paragraph.push(line);
  }
  flushParagraph(); flushList();
  if (code) blocks.push({ type: "code", language: code.language, text: code.lines.join("\n"), complete: false });
  return { source, blocks, streaming: !options.complete };
}
