export type AuroraProvider = "groq" | "openrouter" | "gemini";
export type AuroraTask = "text" | "image" | "document" | "media";

export interface ProviderEnvironment {
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GROQ_MODEL?: string;
  GROQ_VISION_MODEL?: string;
  OPENROUTER_MODEL?: string;
  GEMINI_MODEL?: string;
}

export interface ProviderDescriptor {
  id: AuroraProvider;
  label: string;
  endpoint: string;
  credential: keyof ProviderEnvironment;
  defaultModel: string;
  visionModel?: string;
  tasks: readonly AuroraTask[];
}

export const AURORA_PROVIDER_REGISTRY: readonly ProviderDescriptor[] = [
  {
    id: "groq",
    label: "Groq",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    credential: "GROQ_API_KEY",
    defaultModel: "openai/gpt-oss-20b",
    visionModel: "qwen/qwen3.6-27b",
    tasks: ["text", "image"]
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    credential: "OPENROUTER_API_KEY",
    defaultModel: "openrouter/free",
    tasks: ["text", "image", "document"]
  },
  {
    id: "gemini",
    label: "Google Gemini",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models",
    credential: "GEMINI_API_KEY",
    defaultModel: "gemini-2.5-flash",
    tasks: ["text", "image", "document", "media"]
  }
] as const;

export function configuredProviders(env: ProviderEnvironment): AuroraProvider[] {
  return AURORA_PROVIDER_REGISTRY
    .filter(provider => Boolean(env[provider.credential]))
    .map(provider => provider.id);
}

export function compatibleProviders(
  configured: readonly AuroraProvider[],
  task: AuroraTask
): AuroraProvider[] {
  return AURORA_PROVIDER_REGISTRY
    .filter(provider => configured.includes(provider.id) && provider.tasks.includes(task))
    .map(provider => provider.id);
}

export function orderProviders(
  configured: readonly AuroraProvider[],
  preferred: string
): AuroraProvider[] {
  const available = AURORA_PROVIDER_REGISTRY
    .map(provider => provider.id)
    .filter(id => configured.includes(id));
  const start = available.includes(preferred as AuroraProvider)
    ? available.indexOf(preferred as AuroraProvider)
    : 0;
  return available.length ? [...available.slice(start), ...available.slice(0, start)] : [];
}

export function resolveProviderModel(
  env: ProviderEnvironment,
  providerId: AuroraProvider,
  task: AuroraTask
): string {
  const provider = AURORA_PROVIDER_REGISTRY.find(item => item.id === providerId)!;
  if (providerId === "groq" && task === "image") {
    return env.GROQ_VISION_MODEL || provider.visionModel || provider.defaultModel;
  }
  const configured = providerId === "groq" ? env.GROQ_MODEL
    : providerId === "openrouter" ? env.OPENROUTER_MODEL
    : env.GEMINI_MODEL;
  return configured || provider.defaultModel;
}

export function providerEndpoint(providerId: AuroraProvider): string {
  return AURORA_PROVIDER_REGISTRY.find(provider => provider.id === providerId)!.endpoint;
}
