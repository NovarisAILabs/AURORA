const COMPONENTS = new Set(["text","heading","image","gallery","comparison","table","chart","diagram","timeline","citation","sources","expandable","card","metrics","project","document"]);
const MAX_ITEMS = 24, MAX_TEXT = 12000;
export function safeAuroraSourceUrl(value) {
  try { const url = new URL(String(value || "")); return url.protocol === "https:" && !url.username && !url.password ? url.href : ""; } catch { return ""; }
}
const cleanText = (value, limit = 1200) => typeof value === "string" ? value.replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]/g, "").slice(0, limit) : "";
function normalizeImage(image) {
  if (!image || typeof image !== "object") return null;
  const url = safeAuroraSourceUrl(image.url || image.previewUrl || image.src);
  if (!url) return null;
  const sourceUrl = safeAuroraSourceUrl(image.sourceUrl || image.pageUrl);
  const licenseUrl = safeAuroraSourceUrl(image.licenseUrl);
  const width = Number(image.width), height = Number(image.height);
  return { url, sourceUrl, licenseUrl, title: cleanText(image.title, 160), caption: cleanText(image.caption, 360),
    alt: cleanText(image.alt, 240) || cleanText(image.title, 160) || "Visual reference",
    creator: cleanText(image.creator || image.attribution, 160), provider: cleanText(image.provider, 80),
    license: cleanText(image.license, 120), origin: ["generated","retrieved","uploaded"].includes(image.origin) ? image.origin : "retrieved",
    width: Number.isFinite(width) && width > 0 ? Math.round(width) : null,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : null };
}
export function validateAuroraVisualBlock(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) || !COMPONENTS.has(input.type)) return null;
  const block = { type: input.type, id: cleanText(input.id, 100), title: cleanText(input.title, 160), description: cleanText(input.description, 900) };
  if (input.type === "image") { block.image = normalizeImage(input.image || input); return block.image ? block : null; }
  if (input.type === "gallery") {
    block.images = (Array.isArray(input.images) ? input.images : []).slice(0, 12).map(normalizeImage).filter(Boolean);
    block.layout = ["grid","carousel","comparison"].includes(input.layout) ? input.layout : "grid";
    return block.images.length ? block : null;
  }
  if (input.type === "table") {
    const columns = (Array.isArray(input.columns) ? input.columns : []).slice(0, 8).map(v => cleanText(v, 100));
    const rows = (Array.isArray(input.rows) ? input.rows : []).slice(0, MAX_ITEMS).map(row => Array.isArray(row) ? row.slice(0, columns.length || 8).map(v => cleanText(String(v ?? ""), 300)) : []);
    if (!columns.length || !rows.length) return null;
    block.columns = columns; block.rows = rows; return block;
  }
  if (input.type === "chart") {
    const points = (Array.isArray(input.data) ? input.data : []).slice(0, MAX_ITEMS).map(row => ({ label: cleanText(row?.label || row?.name, 80), value: Number(row?.value) })).filter(row => row.label && Number.isFinite(row.value));
    if (!points.length) return null;
    block.data = points; block.chartType = ["line","bar","area"].includes(input.chartType) ? input.chartType : "bar";
    block.unit = cleanText(input.unit, 40); block.sourceUrl = safeAuroraSourceUrl(input.sourceUrl); return block;
  }
  if (input.type === "timeline" || input.type === "diagram") {
    block.items = (Array.isArray(input.items || input.steps) ? (input.items || input.steps) : []).slice(0, MAX_ITEMS).map((item, i) => ({ title: cleanText(item?.title || item?.label || "Step " + (i+1), 120), text: cleanText(item?.text || item?.description, 360) })).filter(item => item.title);
    return block.items.length ? block : null;
  }
  if (input.type === "citation" || input.type === "sources") {
    block.sources = (Array.isArray(input.sources) ? input.sources : [input]).slice(0, 12).map(source => ({ title: cleanText(source?.title || source?.name || "Source", 180), url: safeAuroraSourceUrl(source?.url), publisher: cleanText(source?.publisher, 100), date: cleanText(source?.date, 40) })).filter(source => source.url);
    return block.sources.length ? block : null;
  }
  if (input.type === "expandable") { block.content = cleanText(input.content, MAX_TEXT); block.label = cleanText(input.label || input.title || "More details", 120); return block.content ? block : null; }
  if (input.type === "comparison" || input.type === "card" || input.type === "metrics" || input.type === "project" || input.type === "document") {
    block.items = (Array.isArray(input.items || input.options || input.metrics) ? (input.items || input.options || input.metrics) : []).slice(0, 8).map(item => ({ title: cleanText(item?.title || item?.label || item?.name, 120), text: cleanText(item?.text || item?.description || item?.value, 500), detail: cleanText(item?.detail, 180) })).filter(item => item.title || item.text);
    block.link = safeAuroraSourceUrl(input.url || input.link); block.linkLabel = cleanText(input.linkLabel || "Open source", 80);
    return block.items.length || block.description || block.link ? block : null;
  }
  block.text = cleanText(input.text, MAX_TEXT);
  return block.text ? block : null;
}
export function normalizeAuroraVisualResponse(payload) {
  const source = Array.isArray(payload) ? payload : Array.isArray(payload?.blocks) ? payload.blocks : [];
  return source.map(validateAuroraVisualBlock).filter(Boolean);
}
export function planAuroraComposition({ prompt = "", content = "", blocks = [] } = {}) {
  const text = String(content || ""), valid = normalizeAuroraVisualResponse(blocks);
  const intent = /\\b(compare|versus|\\bvs\\.?\\b)\\b/i.test(prompt) ? "comparison" : /\\b(explain|teach|photosynthesis|diagram|how does)\\b/i.test(prompt) ? "education" : /\\b(research|sources|evidence|latest)\\b/i.test(prompt) ? "research" : "conversation";
  const hasUsefulVisual = valid.some(block => ["image","gallery","chart","table","diagram","timeline","comparison"].includes(block.type));
  const plain = !hasUsefulVisual && text.length < 1800 && !/\\|.+\\|/.test(text);
  return Object.freeze({ version: 1, intent, strategy: plain ? "text-first" : hasUsefulVisual ? "contextual-mixed" : "structured-text",
    blocks: valid, imageCount: valid.reduce((n,b)=>n+(b.type==="image"?1:b.type==="gallery"?b.images.length:0),0),
    preserveConversation: true, allowArbitraryHtml: false });
}
export const AURORA_VISUAL_COMPONENTS = Object.freeze([...COMPONENTS]);
