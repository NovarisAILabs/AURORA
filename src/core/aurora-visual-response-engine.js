/**
 * AURORA Intelligent Visual Response Engine
 * Provider-independent, validated UI protocol and deterministic composition planner.
 * Model output is data only: the renderer never executes model-supplied HTML or scripts.
 */
export const AURORA_VISUAL_PROTOCOL_VERSION = 1;
export const AURORA_VISUAL_COMPONENTS = Object.freeze([
  "card", "image", "gallery", "comparison", "chart", "table", "diagram",
  "timeline", "expandable", "source", "metrics", "status", "checklist",
  "flow", "interactive", "research", "action", "map", "weather", "generative-ui"
]);
const MAX_TEXT = 4000;
const MAX_ITEMS = 24;
const text = (value, limit = MAX_TEXT) => typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").slice(0, limit) : "";
export function safeVisualUrl(value, { allowHttp = false } = {}) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) return "";
    if (url.username || url.password) return "";
    return url.href;
  } catch { return ""; }
}
function normalizeImage(item) {
  if (typeof item === "string") item = { url: item };
  if (!item || typeof item !== "object") return null;
  const url = safeVisualUrl(item.url || item.imageUrl || item.src);
  if (!url) return null;
  const sourceUrl = safeVisualUrl(item.sourceUrl || item.pageUrl || item.originalPageUrl);
  return {
    url,
    originalUrl: safeVisualUrl(item.originalUrl || item.downloadUrl),
    mimeType: text(item.mimeType, 80),
    retrievedAt: text(item.retrievedAt, 80),
    thumbnailUrl: safeVisualUrl(item.thumbnailUrl) || url,
    title: text(item.title || item.alt || "Visual reference", 180) || "Visual reference",
    caption: text(item.caption, 360),
    alt: text(item.alt || item.title || item.caption || "Visual reference", 240) || "Visual reference",
    creator: text(item.creator || item.author, 120),
    attribution: text(item.attribution, 180),
    publisher: text(item.publisher || item.provider, 120),
    license: text(item.license, 120),
    sourceUrl,
    generated: item.generated === true,
    width: Number.isFinite(Number(item.width)) && Number(item.width) > 0 ? Math.min(12000, Number(item.width)) : null,
    height: Number.isFinite(Number(item.height)) && Number(item.height) > 0 ? Math.min(12000, Number(item.height)) : null
  };
}
export function validateAuroraVisualBlock(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, reason: "invalid_object" };
  const type = text(input.type, 40).toLowerCase();
  if (!AURORA_VISUAL_COMPONENTS.includes(type)) return { ok: false, reason: "unsupported_type" };
  const output = { protocol: AURORA_VISUAL_PROTOCOL_VERSION, type, title: text(input.title, 180), description: text(input.description, 600) };
  if (!output.title && type !== "image") return { ok: false, reason: "missing_title" };
  if (type === "image") {
    const image = normalizeImage(input.image || input);
    if (!image) return { ok: false, reason: "invalid_image_url" };
    output.image = image;
  }
  if (type === "gallery") {
    const seen = new Set();
    output.images = (Array.isArray(input.images) ? input.images : []).slice(0, MAX_ITEMS)
      .map(normalizeImage).filter(image => image && !seen.has(image.url) && seen.add(image.url));
    if (!output.images.length) return { ok: false, reason: "empty_gallery" };
    output.layout = ["grid", "carousel", "pair", "bento"].includes(input.layout) ? input.layout : "grid";
  }
  if (type === "comparison") {
    output.items = (Array.isArray(input.items) ? input.items : Array.isArray(input.options) ? input.options : []).slice(0, 4).map(item => ({
      title: text(item?.title || item?.label, 120), description: text(item?.description || item?.text, 700),
      image: normalizeImage(item?.image)
    })).filter(item => item.title || item.description);
    if (output.items.length < 2) return { ok: false, reason: "comparison_needs_two_items" };
  }
  if (type === "table") {
    output.headers = (Array.isArray(input.headers) ? input.headers : []).slice(0, 8).map(value => text(String(value), 100));
    output.rows = (Array.isArray(input.rows) ? input.rows : []).slice(0, 30).map(row => Array.isArray(row) ? row.slice(0, 8).map(value => text(String(value), 300)) : []);
    if (!output.headers.length || !output.rows.length) return { ok: false, reason: "invalid_table" };
  }
  if (type === "timeline" || type === "diagram" || type === "flow") {
    output.steps = (Array.isArray(input.steps) ? input.steps : []).slice(0, 16).map((step, index) => ({
      title: text(step?.title || step?.label || "Step " + (index + 1), 140),
      text: text(step?.text || step?.description, 500),
      date: text(step?.date, 80)
    }));
    if (!output.steps.length) return { ok: false, reason: "empty_sequence" };
  }
  if (type === "expandable") {
    output.sections = (Array.isArray(input.sections) ? input.sections : []).slice(0, 12).map(section => ({
      title: text(section?.title || section?.label, 140), content: text(section?.content || section?.text, 1600)
    })).filter(section => section.title && section.content);
    if (!output.sections.length) return { ok: false, reason: "empty_sections" };
  }
  if (type === "source") {
    output.sources = (Array.isArray(input.sources) ? input.sources : []).slice(0, 12).map(source => ({
      title: text(source?.title || source?.name || "Source", 180),
      url: safeVisualUrl(source?.url),
      publisher: text(source?.publisher || source?.domain, 120),
      publishedAt: text(source?.publishedAt, 80)
    })).filter(source => source.url);
    if (!output.sources.length) return { ok: false, reason: "no_verified_urls" };
  }
  if (type === "chart") {
    output.data = (Array.isArray(input.data) ? input.data : []).slice(0, 30).map(row => ({
      label: text(row?.label || row?.name, 100), value: Number(row?.value)
    })).filter(row => row.label && Number.isFinite(row.value));
    output.unit = text(input.unit, 40);
    output.chartType = ["bar", "line", "area", "pie", "donut", "scatter", "histogram"].includes(input.chartType) ? input.chartType : "bar";
    if (!output.data.length) return { ok: false, reason: "invalid_chart_data" };
  }
  if (["card", "research", "action", "interactive", "checklist", "metrics", "status", "map", "generative-ui"].includes(type)) {
    output.items = (Array.isArray(input.items) ? input.items : []).slice(0, MAX_ITEMS).map(item => typeof item === "string" ? text(item, 400) : ({
      title: text(item?.title || item?.label, 160), text: text(item?.text || item?.description, 600),
      url: safeVisualUrl(item?.url), status: text(item?.status, 60)
    }));
    if (Array.isArray(input.sources)) output.sources = input.sources.slice(0, 12).map(source => ({
      title: text(source?.title || source?.name || "Source", 180), url: safeVisualUrl(source?.url)
    })).filter(source => source.url);
  }
  if (type === "generative-ui") {
    output.component = ["metrics", "slider", "choices", "bar-chart", "comparison"].includes(input.component) ? input.component : "comparison";
    output.min = Number.isFinite(Number(input.min)) ? Number(input.min) : 0;
    output.max = Number.isFinite(Number(input.max)) ? Number(input.max) : 100;
    output.step = Number.isFinite(Number(input.step)) ? Number(input.step) : 1;
    output.value = Number.isFinite(Number(input.value)) ? Number(input.value) : output.min;
    output.label = text(input.label, 100);
    output.options = (Array.isArray(input.options) ? input.options : []).slice(0, 8).map(item => typeof item === "string" ? text(item, 120) : ({ title: text(item?.title || item?.label, 120), description: text(item?.description || item?.text, 300) }));
    output.metrics = (Array.isArray(input.metrics) ? input.metrics : []).slice(0, 6).map(metric => ({ label: text(metric?.label, 80), value: text(String(metric?.value ?? ""), 48), detail: text(metric?.detail, 120) }));
    output.data = (Array.isArray(input.data) ? input.data : []).slice(0, 12).map(row => ({ label: text(row?.label || row?.name, 80), value: Number(row?.value) })).filter(row => row.label && Number.isFinite(row.value));
  }
  if (type === "metrics") {
    output.metrics = (Array.isArray(input.metrics) ? input.metrics : []).slice(0, 6).map(metric => ({
      label: text(metric?.label, 80), value: text(String(metric?.value ?? ""), 48), detail: text(metric?.detail, 120)
    }));
  }
  if (type === "weather") {
    const current = input.current && typeof input.current === "object" ? input.current : {};
    output.location = text(input.location, 180);
    output.updatedAt = text(input.updatedAt, 80);
    output.current = {
      description: text(current.description, 100),
      temperature: current.temperature == null ? null : Number.isFinite(Number(current.temperature)) ? Number(current.temperature) : null,
      feelsLike: current.feelsLike == null ? null : Number.isFinite(Number(current.feelsLike)) ? Number(current.feelsLike) : null,
      humidity: current.humidity == null ? null : Math.max(0, Math.min(100, Number(current.humidity))),
      windSpeed: current.windSpeed == null ? null : Math.max(0, Number(current.windSpeed)),
      windUnit: text(current.windUnit, 16) || "km/h",
      temperatureUnit: text(current.temperatureUnit, 8) || "°C",
      rainChance: current.rainChance == null ? null : Math.max(0, Math.min(100, Number(current.rainChance)))
    };
    output.forecast = (Array.isArray(input.forecast) ? input.forecast : []).slice(0, 3).map(day => ({
      date: text(day?.date, 24), description: text(day?.description, 80),
      high: day?.high == null ? null : Number(day.high), low: day?.low == null ? null : Number(day.low),
      rainChance: day?.rainChance == null ? null : Math.max(0, Math.min(100, Number(day.rainChance))),
      temperatureUnit: text(day?.temperatureUnit, 8) || output.current.temperatureUnit
    }));
    output.source = text(input.source, 80) || "Open-Meteo";
    if (!output.location || !output.current.description || output.current.temperature === null) return { ok: false, reason: "incomplete_weather_data" };
  }
  if (type === "status") {
    output.status = ["error", "stale", "info", "live"].includes(input.status) ? input.status : "info";
    output.freshness = text(input.freshness, 120);
    output.updatedAt = text(input.updatedAt, 80);
  }
  if (type === "map") {
    output.address = text(input.address, 240);
    output.mapUrl = safeVisualUrl(input.mapUrl);
  }
  if (type === "action") {
    output.actions = (Array.isArray(input.actions) ? input.actions : []).slice(0, 3).map(action => ({
      label: text(action?.label || action?.title, 100), description: text(action?.description, 240), url: safeVisualUrl(action?.url)
    }));
  }
  return { ok: true, value: output };
}
/**
 * Returns the visual blocks that may be revealed at the current text-stream position.
 * A missing/large afterParagraph value is deliberately held until completion.
 */
export function getAuroraProgressiveVisualBlocks(blocks, paragraphCount = 0, complete = false) {
  const ordered = (Array.isArray(blocks) ? blocks : [])
    .slice()
    .sort((a, b) => Number(a?.afterParagraph ?? 1000) - Number(b?.afterParagraph ?? 1000));
  if (complete) return ordered;
  return ordered.filter(block => {
    const position = Number(block?.afterParagraph ?? 1000);
    return Number.isFinite(position) && position < 1000 && position <= Math.max(0, Number(paragraphCount) || 0);
  });
}
export function normalizeAuroraVisualResponse(input) {
  const raw = typeof input === "string" ? { text: input } : input && typeof input === "object" ? input : { text: "" };
  const sourceText = text(raw.text || raw.content || raw.answer || "", 100000);
  const candidates = Array.isArray(raw.ui) ? raw.ui : Array.isArray(raw.blocks) ? raw.blocks : [];
  const blocks = [];
  const errors = [];
  for (const candidate of candidates.slice(0, 40)) {
    const result = validateAuroraVisualBlock(candidate);
    if (result.ok) blocks.push({ ...result.value, afterParagraph: Number.isInteger(candidate?.afterParagraph) ? Math.max(0, Math.min(1000, candidate.afterParagraph)) : 1000 });
    else errors.push(result.reason);
  }
  return { protocol: AURORA_VISUAL_PROTOCOL_VERSION, text: sourceText, blocks, errors };
}
export function composeAuroraResponse(content = "", options = {}) {
  const source = String(content || "");
  const images = [...source.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)]
    .map(match => ({ alt: match[1], url: match[2] }));
  const uniqueImages = images.filter((item, index) => images.findIndex(other => other.url === item.url) === index);
  const words = source.trim().split(/\s+/).filter(Boolean).length;
  const hasTable = /^\s*\|.+\|\s*$/m.test(source);
  const hasCode = /\x60{3}/.test(source);
  const hasStructured = /"type"\s*:\s*"(?:card|metrics|chart|flow|diagram|interactive|research|action|status|checklist|image|gallery|comparison|table|timeline|expandable|source)"/i.test(source);
  const intent = String(options.intent || "");
  let strategy = "text";
  if (hasCode) strategy = "code";
  else if (hasStructured || uniqueImages.length > 0) strategy = "mixed";
  else if (hasTable || /\b(compare|comparison|versus|\bvs\.?\b)\b/i.test(intent + " " + source)) strategy = "structured";
  else if (words > 120 || /^\s*#{1,3}\s+/m.test(source)) strategy = "editorial";
  const placements = [];
  const seen = new Set();
  for (const match of source.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)) {
    if (seen.has(match[2])) continue;
    seen.add(match[2]);
    const before = source.slice(0, match.index);
    const paragraphIndex = before.split(/\n\s*\n/).length - 1;
    placements.push({ type: "image", afterParagraph: paragraphIndex, alt: text(match[1], 240), url: match[2], layout: uniqueImages.length > 1 ? "gallery-item" : "inline" });
  }
  return Object.freeze({ strategy, density: words > 420 ? "long" : words < 70 ? "compact" : "balanced", placements, features: Object.freeze({ hasCode, hasTable, hasStructured, imageCount: uniqueImages.length }) });
}
