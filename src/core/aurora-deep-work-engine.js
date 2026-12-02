const BUILD_INTENT = /\b(build|create|develop|implement|make|generate|ship|finish|repair|redesign)\b/i;
const SOFTWARE_INTENT = /\b(app|application|website|web app|dashboard|platform|software|project|codebase|frontend|backend|mobile app|admin panel|portal)\b/i;

export function isAuroraDeepWorkRequest(request, artifactRequest = false) {
  const text = String(request || "").trim();
  if (!text) return false;
  const words = text.split(/\s+/).length;
  return Boolean(artifactRequest) || (BUILD_INTENT.test(text) && SOFTWARE_INTENT.test(text) && words >= 5);
}

export function createAuroraDeepWorkStages(request) {
  const goal = String(request || "").trim();
  return [
    {
      id: "plan",
      label: "Engineering plan",
      detail: "Breaking the brief into requirements, screens, data, states and acceptance checks.",
      instructions: "You are the lead engineer. Analyse the user's full brief before implementation. Produce a concrete engineering plan: explicit requirements, assumptions, screen/page inventory, user flows, data model, component boundaries, responsive behaviour, accessibility, error/empty/loading states, security/privacy constraints, and a testable acceptance checklist. Identify ambiguities and choose safe sensible defaults instead of asking a question for every detail. Do NOT write the final app yet. Preserve every explicit user requirement."
    },
    {
      id: "build",
      label: "Implementation",
      detail: "Building the deliverable from the approved plan and specialist findings.",
      instructions: "Act as the implementation team. Build the complete requested deliverable using the plan and specialist findings supplied below. Do not merely describe it. For web apps, return a complete working artifact with all required files, real navigation, functional controls, responsive layouts, realistic sample data where needed, validation, and useful empty/loading/error states. Avoid placeholder buttons and fake integrations. Keep the user's exact scope. Return the full artifact envelope and source files required by AURORA."
    },
    {
      id: "review",
      label: "Engineering review",
      detail: "Reviewing the implementation against the original brief and correcting omissions.",
      instructions: "You are an independent senior engineer and QA reviewer. Compare the implementation against the original request, engineering plan and acceptance checklist. Find missing requirements, broken interactions, accessibility/responsive problems, unsafe assumptions and incomplete files. Correct the implementation rather than only listing problems. Return the complete corrected artifact envelope with all source files, preserving its exact format. If something cannot genuinely be tested or integrated in this environment, say so explicitly and do not claim it passed."
    }
  ];
}

export async function runAuroraDeepWork({ request, artifactRequest, runStage, onStage }) {
  const deep = isAuroraDeepWorkRequest(request, artifactRequest);
  const stages = deep ? createAuroraDeepWorkStages(request) : [{
    id: "response",
    label: "Response",
    detail: "Preparing a direct answer.",
    instructions: "Answer the user's request directly and accurately."
  }];
  let previous = "";
  let finalResult = null;
  const receipts = [];
  for (let index = 0; index < stages.length; index += 1) {
    const stage = stages[index];
    onStage?.({ ...stage, status: "in_progress", index, total: stages.length });
    const result = await runStage({
      stage,
      request: String(request || ""),
      priorOutput: previous,
      previousReceipts: receipts,
      deepWork: deep
    });
    const output = String(result?.reply || "").trim();
    if (!output) throw new Error("AURORA's " + stage.label.toLowerCase() + " stage returned no usable result.");
    receipts.push({ stage: stage.id, label: stage.label, provider: result.provider || "unknown", model: result.model || "", completed: true });
    previous = output;
    finalResult = result;
    onStage?.({ ...stage, status: "completed", index, total: stages.length, detail: stage.detail });
  }
  return { ...finalResult, reply: previous, deepWork: deep, stages: receipts };
}
