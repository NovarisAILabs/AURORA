/**
 * AURORA reusable template registry.
 * Templates are permanent UI shells; feature payloads supply data, not new markup.
 */
export const AURORA_TEMPLATE_REGISTRY = Object.freeze({
  "visual.card": { id:"visual.card", family:"information", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.live": { id:"visual.live", family:"information", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.research": { id:"visual.research", family:"research", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.action": { id:"visual.action", family:"actions", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.map": { id:"visual.map", family:"location", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.metrics": { id:"visual.metrics", family:"data", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.status": { id:"visual.status", family:"information", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.image": { id:"visual.image", family:"media", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.gallery": { id:"visual.gallery", family:"media", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.comparison": { id:"visual.comparison", family:"data", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.chart": { id:"visual.chart", family:"data", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.table": { id:"visual.table", family:"data", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.diagram": { id:"visual.diagram", family:"explainers", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.flow": { id:"visual.flow", family:"explainers", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.timeline": { id:"visual.timeline", family:"explainers", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.expandable": { id:"visual.expandable", family:"interactive", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.interactive": { id:"visual.interactive", family:"interactive", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.checklist": { id:"visual.checklist", family:"interactive", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.source": { id:"visual.source", family:"research", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.generative-ui": { id:"visual.generative-ui", family:"interactive", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "visual.mcp-app": { id:"visual.mcp-app", family:"integrations", surface:"chat", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.document": { id:"artifact.document", family:"documents", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.spreadsheet": { id:"artifact.spreadsheet", family:"data", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.presentation": { id:"artifact.presentation", family:"documents", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.code": { id:"artifact.code", family:"developer", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.form": { id:"artifact.form", family:"interactive", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.quiz": { id:"artifact.quiz", family:"learning", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.workflow": { id:"artifact.workflow", family:"automation", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] },
  "artifact.media": { id:"artifact.media", family:"media", surface:"workspace", fallback:"text", states:["ready","loading","error","empty"] }
});
export const AURORA_TEMPLATE_TYPE_MAP = Object.freeze({
  card:"visual.card", live:"visual.live", research:"visual.research", action:"visual.action", map:"visual.map",
  metrics:"visual.metrics", status:"visual.status", image:"visual.image", gallery:"visual.gallery", comparison:"visual.comparison",
  chart:"visual.chart", table:"visual.table", diagram:"visual.diagram", flow:"visual.flow", timeline:"visual.timeline",
  expandable:"visual.expandable", interactive:"visual.interactive", checklist:"visual.checklist", source:"visual.source",
  "generative-ui":"visual.generative-ui", "mcp-app":"visual.mcp-app",
  document:"artifact.document", spreadsheet:"artifact.spreadsheet", presentation:"artifact.presentation",
  code:"artifact.code", form:"artifact.form", quiz:"artifact.quiz", workflow:"artifact.workflow", media:"artifact.media"
});
export function resolveAuroraTemplate(type) {
  const key = typeof type === "string" ? type.trim().toLowerCase() : "";
  const templateId = AURORA_TEMPLATE_TYPE_MAP[key];
  return templateId ? AURORA_TEMPLATE_REGISTRY[templateId] || null : null;
}
export function resolveAuroraTemplateById(templateId) {
  return typeof templateId === "string" ? AURORA_TEMPLATE_REGISTRY[templateId] || null : null;
}
export function normalizeAuroraTemplateState(data) {
  const state = typeof data?.templateState === "string" ? data.templateState.toLowerCase() : "ready";
  return ["ready","loading","error","empty"].includes(state) ? state : "ready";
}
