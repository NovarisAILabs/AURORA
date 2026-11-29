import {
  AURORA_PROVIDER_REGISTRY,
  compatibleProviders,
  orderProviders,
  resolveProviderModel,
  type AuroraProvider,
  type AuroraTask,
  type ProviderEnvironment
} from "./provider-registry";

export type AuroraIntent = "coding" | "research" | "analysis" | "learning" | "writing" | "general";
export type AuroraComplexity = "low" | "medium" | "high";

export interface AuroraRoutePlan {
  task: AuroraTask;
  intent: AuroraIntent;
  complexity: AuroraComplexity;
  mode: "automatic" | "manual";
  providerOrder: AuroraProvider[];
  selectedProvider: AuroraProvider;
  selectedModel: string;
}

export function classifyAuroraIntent(query: string): AuroraIntent {
  const value = query.toLowerCase();
  if (/\b(code|coding|debug|javascript|typescript|python|api|stack trace|compile|build error|refactor)\b/.test(value)) return "coding";
  if (/\b(search|research|investigate|latest|current|news|sources|browse|look up)\b/.test(value)) return "research";
  if (/\b(compare|analyse|analyze|evaluate|trade-off|pros and cons|reason through)\b/.test(value)) return "analysis";
  if (/\b(teach|explain|lesson|homework|study|practice|learn)\b/.test(value)) return "learning";
  if (/\b(write|rewrite|draft|email|essay|summarize|summarise|translate|proofread)\b/.test(value)) return "writing";
  return "general";
}

export function estimateAuroraComplexity(query: string, messageCount = 1): AuroraComplexity {
  const value = query.trim();
  const signals = [
    /\b(step by step|comprehensive|in depth|deep dive|architecture|design a system|multiple|compare|evaluate|debug|refactor|research)\b/i.test(value),
    value.length > 900,
    messageCount >= 8,
    (value.match(/[?;]/g) || []).length >= 3,
    /\b(production ready|end to end|full implementation|multi[- ]stage)\b/i.test(value)
  ].filter(Boolean).length;
  if (signals >= 2) return "high";
  if (signals === 1 || value.length > 240) return "medium";
  return "low";
}

export function taskPriority(intent: AuroraIntent, task: AuroraTask, complexity: AuroraComplexity): AuroraProvider[] {
  if (task === "media" || task === "document") return ["gemini", "openrouter", "groq"];
  if (complexity === "high" && (intent === "coding" || intent === "analysis")) return ["openrouter", "gemini", "groq"];
  if (complexity === "high") return ["gemini", "openrouter", "groq"];
  if (intent === "coding" || intent === "analysis") return ["openrouter", "groq", "gemini"];
  if (intent === "research") return ["gemini", "openrouter", "groq"];
  if (complexity === "medium") return ["gemini", "groq", "openrouter"];
  return ["groq", "gemini", "openrouter"];
}

export function routeAuroraRequest(args: {
  env: ProviderEnvironment;
  configured: readonly AuroraProvider[];
  task: AuroraTask;
  query: string;
  messageCount: number;
  preferredProvider?: string;
  preferredModel?: string;
}): AuroraRoutePlan | null {
  const intent = classifyAuroraIntent(args.query);
  const complexity = estimateAuroraComplexity(args.query, args.messageCount);
  const compatible = compatibleProviders(args.configured, args.task);
  if (!compatible.length) return null;

  let manualProvider: AuroraProvider | undefined;
  let manualModel: string | undefined;
  if (args.preferredModel) {
    for (const provider of AURORA_PROVIDER_REGISTRY) {
      const models = [provider.defaultModel, provider.visionModel].filter(Boolean);
      if (models.includes(args.preferredModel)) {
        manualProvider = provider.id;
        manualModel = args.preferredModel;
        break;
      }
    }
    if (!manualProvider) return null;
  }
  if (args.preferredProvider) {
    if (!AURORA_PROVIDER_REGISTRY.some(p => p.id === args.preferredProvider)) return null;
    manualProvider = args.preferredProvider as AuroraProvider;
  }
  if (manualProvider && (!compatible.includes(manualProvider) ||
      (manualModel && ![resolveProviderModel(args.env, manualProvider, args.task),
        AURORA_PROVIDER_REGISTRY.find(p => p.id === manualProvider)?.defaultModel,
        AURORA_PROVIDER_REGISTRY.find(p => p.id === manualProvider)?.visionModel].includes(manualModel)))) {
    return null;
  }

  const mode = manualProvider ? "manual" : "automatic";
  const preferred = manualProvider || taskPriority(intent, args.task, complexity).find(id => compatible.includes(id)) || compatible[0];
  const ordered = mode === "manual"
    ? orderProviders(compatible, preferred)
    : [...taskPriority(intent, args.task, complexity).filter(id => compatible.includes(id)),
       ...compatible.filter(id => !taskPriority(intent, args.task, complexity).includes(id))];
  const selectedProvider = ordered[0];
  return {
    task: args.task,
    intent,
    complexity,
    mode,
    providerOrder: ordered,
    selectedProvider,
    selectedModel: manualModel || resolveProviderModel(args.env, selectedProvider, args.task)
  };
}

export function providerCatalog(env: ProviderEnvironment) {
  return AURORA_PROVIDER_REGISTRY.map(provider => {
    const configured = Boolean(env[provider.credential]);
    return {
      id: provider.id,
      label: provider.label,
      configured,
      status: configured ? "ready" : "not_configured",
      tasks: [...provider.tasks],
      models: [...new Set([provider.defaultModel, provider.visionModel].filter(Boolean))],
      defaultModel: provider.defaultModel
    };
  });
}
