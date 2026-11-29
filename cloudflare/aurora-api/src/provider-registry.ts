export type AuroraProvider = "groq" | "openrouter" | "gemini" | "openai" | "anthropic" | "xai";
export type AuroraTask = "text" | "image" | "document" | "media";
export type ProviderApi = "openai-compatible" | "anthropic" | "gemini";

export interface ProviderEnvironment {
  GROQ_API_KEY?: string; OPENROUTER_API_KEY?: string; GEMINI_API_KEY?: string;
  OPENAI_API_KEY?: string; ANTHROPIC_API_KEY?: string; XAI_API_KEY?: string;
  GROQ_MODEL?: string; GROQ_VISION_MODEL?: string; OPENROUTER_MODEL?: string;
  GEMINI_MODEL?: string; OPENAI_MODEL?: string; ANTHROPIC_MODEL?: string; XAI_MODEL?: string;
}

export interface ProviderDescriptor {
  id: AuroraProvider;
  label: string;
  endpoint: string;
  credential: keyof ProviderEnvironment;
  modelEnvironment: keyof ProviderEnvironment;
  defaultModel: string;
  models: readonly string[];
  api: ProviderApi;
  tasks: readonly AuroraTask[];
}

export const AURORA_PROVIDER_REGISTRY: readonly ProviderDescriptor[] = [
  { id: "groq", label: "Groq", endpoint: "https://api.groq.com/openai/v1/chat/completions", credential: "GROQ_API_KEY", modelEnvironment: "GROQ_MODEL", defaultModel: "openai/gpt-oss-20b", models: ["openai/gpt-oss-20b", "qwen/qwen3.6-27b"], api: "openai-compatible", tasks: ["text", "image"] },
  { id: "openrouter", label: "OpenRouter", endpoint: "https://openrouter.ai/api/v1/chat/completions", credential: "OPENROUTER_API_KEY", modelEnvironment: "OPENROUTER_MODEL", defaultModel: "openrouter/free", models: ["openrouter/free"], api: "openai-compatible", tasks: ["text", "image", "document"] },
  { id: "gemini", label: "Google Gemini", endpoint: "https://generativelanguage.googleapis.com/v1beta/models", credential: "GEMINI_API_KEY", modelEnvironment: "GEMINI_MODEL", defaultModel: "gemini-2.5-flash", models: ["gemini-2.5-flash", "gemini-2.5-flash-lite"], api: "gemini", tasks: ["text", "image", "document", "media"] },
  { id: "openai", label: "OpenAI", endpoint: "https://api.openai.com/v1/chat/completions", credential: "OPENAI_API_KEY", modelEnvironment: "OPENAI_MODEL", defaultModel: "gpt-4.1-mini", models: ["gpt-4.1-mini", "gpt-4.1"], api: "openai-compatible", tasks: ["text", "image"] },
  { id: "anthropic", label: "Anthropic Claude", endpoint: "https://api.anthropic.com/v1/messages", credential: "ANTHROPIC_API_KEY", modelEnvironment: "ANTHROPIC_MODEL", defaultModel: "claude-sonnet-4-5", models: ["claude-sonnet-4-5", "claude-haiku-4-5"], api: "anthropic", tasks: ["text", "image"] },
  { id: "xai", label: "xAI Grok", endpoint: "https://api.x.ai/v1/chat/completions", credential: "XAI_API_KEY", modelEnvironment: "XAI_MODEL", defaultModel: "grok-4.7", models: ["grok-4.7"], api: "openai-compatible", tasks: ["text", "image"] }
] as const;

export function configuredProviders(env: ProviderEnvironment): AuroraProvider[] {
  return AURORA_PROVIDER_REGISTRY.filter(provider => Boolean(env[provider.credential])).map(provider => provider.id);
}
export function compatibleProviders(configured: readonly AuroraProvider[], task: AuroraTask): AuroraProvider[] {
  return AURORA_PROVIDER_REGISTRY.filter(provider => configured.includes(provider.id) && provider.tasks.includes(task)).map(provider => provider.id);
}
export function orderProviders(configured: readonly AuroraProvider[], preferred: string): AuroraProvider[] {
  const available = AURORA_PROVIDER_REGISTRY.map(provider => provider.id).filter(id => configured.includes(id));
  const start = available.includes(preferred as AuroraProvider) ? available.indexOf(preferred as AuroraProvider) : 0;
  return available.length ? [...available.slice(start), ...available.slice(0, start)] : [];
}
export function resolveProviderModel(env: ProviderEnvironment, providerId: AuroraProvider, task: AuroraTask): string {
  const provider = AURORA_PROVIDER_REGISTRY.find(item => item.id === providerId)!;
  if (providerId === "groq" && task === "image") return env.GROQ_VISION_MODEL || "qwen/qwen3.6-27b";
  return String(env[provider.modelEnvironment] || provider.defaultModel);
}
export function providerEndpoint(providerId: AuroraProvider): string {
  return AURORA_PROVIDER_REGISTRY.find(provider => provider.id === providerId)!.endpoint;
}
