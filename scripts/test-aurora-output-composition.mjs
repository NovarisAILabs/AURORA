import assert from "node:assert/strict";
import { planAuroraOutput } from "../src/core/aurora-output-intelligence-engine.js";

const simple = planAuroraOutput("Hello there.");
assert.equal(simple.layout, "conversation");
assert.equal(simple.recommendations.keepSimpleAnswersTextFirst, true);
const research = planAuroraOutput("# NVIDIA\n\nA comprehensive research brief about a global computing company.\n\n## History\n\nIts evolution over time.\n\n## Global impact\n\nIts influence across industries.\n\n## Competitors\n\nCompare the alternatives.\n\n## Future\n\nResearch and development.");
assert.equal(research.kind, "research");
assert.equal(research.profile, "research-brief");
assert.ok(research.sections.length >= 4);
assert.ok(research.visualBudget >= 1);
const images = planAuroraOutput("# Topic\n\n![One](https://img.example/a.jpg)\n\n![Two](https://img.example/b.jpg)\n\n![Three](https://img.example/c.jpg)");
assert.equal(images.recommendations.useBentoGallery, true);
assert.equal(images.features.imageCount, 3);
const comparison = planAuroraOutput("Compare A vs B.");
assert.equal(comparison.profile, "comparison");
assert.equal(comparison.recommendations.useSideBySideComparison, true);
console.log("AURORA output intelligence and composition tests passed.");

const education = planAuroraOutput("Explain how GPUs process parallel workloads.");
assert.equal(education.profile, "teaching");
const procedure = planAuroraOutput("1. Prepare the project\n2. Build the app\n3. Test the result");
assert.equal(procedure.profile, "step-by-step");
