import assert from "node:assert/strict";
import { AURORA_TEMPLATE_REGISTRY, AURORA_TEMPLATE_TYPE_MAP, normalizeAuroraTemplateState, resolveAuroraTemplate, resolveAuroraTemplateById } from "../src/core/aurora-template-registry.js";
import { AURORA_VISUAL_COMPONENTS } from "../src/core/aurora-visual-response-engine.js";
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const host = readFileSync(new URL("../src/components/AuroraTemplateSystem.jsx", import.meta.url), "utf8");
for (const type of AURORA_VISUAL_COMPONENTS) {
  const template = resolveAuroraTemplate(type);
  assert.ok(template, type + " must have a prebuilt template");
  assert.ok(template.states.includes("ready") && template.states.includes("loading") && template.states.includes("error") && template.states.includes("empty"), type + " must share lifecycle states");
}
for (const surface of ["document","spreadsheet","presentation","code","form","quiz","workflow","media"]) {
  assert.ok(resolveAuroraTemplate(surface), surface + " must have a reusable workspace template");
}
for (const [type,id] of Object.entries(AURORA_TEMPLATE_TYPE_MAP)) assert.equal(resolveAuroraTemplate(type).id,id);
assert.equal(resolveAuroraTemplate("unknown-template"),null);
assert.equal(resolveAuroraTemplateById("artifact.document").surface,"workspace");
assert.equal(normalizeAuroraTemplateState({templateState:"loading"}),"loading");
assert.equal(normalizeAuroraTemplateState({templateState:"broken"}),"ready");
assert.match(app,/AuroraTemplateHost/,"chat visual renderers must use the shared template host");
assert.match(host,/AuroraTemplateSkeleton/);
assert.match(host,/AuroraTemplateError/);
assert.match(host,/AuroraTemplateEmpty/);
console.log("AURORA reusable template system checks passed.");
