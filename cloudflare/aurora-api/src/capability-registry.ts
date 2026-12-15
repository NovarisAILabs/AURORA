import { handleResearch, shouldSearchWeb } from "./research";
import { handleWeather } from "./weather";
import { handleMediaSearch } from "./media-search";

type CapabilityStatus = "available" | "needs_input" | "unavailable" | "failed" | "executed";
type CapabilityResult = {
  capability: string;
  status: CapabilityStatus;
  executed: boolean;
  context: string;
  evidence?: Array<{ label: string; text: string; sources: string[] }>;
  error?: string;
};

const WEATHER_INTENT = /\b(weather|forecast|temperature|rain chance|will it rain|is it raining)\b/i;
const MEDIA_INTENT = /\b(find|search for|show me|show|display|get me)\b[\s\S]{0,50}\b(images?|photos?|pictures?|visuals?|videos?|footage|clips?)\b|\b(images?|photos?|pictures?|videos?|footage)\b[\s\S]{0,40}\b(of|about|showing)\b/i;

function clean(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function isDeviceLocationRequest(value: string): boolean {
  return /\b(?:my|current|present)\s+(?:corner\s+)?location\b|\bnear me\b|\bweather here\b/i.test(value);
}

function extractWeatherLocationFromText(value: string): string {
  if (isDeviceLocationRequest(value)) return "";
  const match = value.match(/\b(?:weather|forecast|temperature|rain chance|will it rain|is it raining)\b[\s\S]{0,60}?\b(?:in|for|at)\s+([\p{L}][\p{L} .,'-]{1,80}?)(?:[?.!,;]|$)/iu);
  if (match) {
    const location = match[1]
      .replace(/\s+(?:today|tomorrow|tonight|now|currently|this\s+(?:morning|afternoon|evening|weekend|week)|next\s+(?:week|weekend)|on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b[\s\S]*$/i, "")
      .trim().replace(/\s+/g, " ").replace(/[,. ]+$/, "");
    if (location && !/^(?:my|current|present)\s+(?:corner\s+)?location$/i.test(location)) return location.slice(0, 100);
  }
  return "";
}

function hasRecentExplicitWeatherLocation(conversationContext: string): boolean {
  return conversationContext.split(/\n+/).reverse().some(message =>
    WEATHER_INTENT.test(message) && Boolean(extractWeatherLocationFromText(message))
  );
}

export function resolveWeatherLocation(query: string, conversationContext = ""): string {
  const current = extractWeatherLocationFromText(query);
  if (current) return current;
  // A short "okay, in Benin" follow-up is a new location only inside an established weather thread.
  if (hasRecentExplicitWeatherLocation(conversationContext)) {
    const continuation = query.match(/^\s*(?:(?:okay|ok|alright|now|and|what about)\s*,?\s*)?(?:in|for|at)\s+([\p{L}][\p{L} .,'-]{1,80}?)[?.!,;]?\s*$/iu);
    if (continuation?.[1]) return continuation[1].trim().replace(/\s+/g, " ").slice(0, 100);
  }
  // Reuse only a location from an earlier user message that explicitly asked about weather.
  // Never infer the user's physical location or borrow an unrelated city from chat history.
  for (const message of conversationContext.split(/\n+/).reverse()) {
    if (!WEATHER_INTENT.test(message)) continue;
    const location = extractWeatherLocationFromText(message);
    if (location) return location;
  }
  return "";
}

export function getChatCapabilityRegistry() {
  return [
    { id: "web_research", label: "Live web research", enabled: true, permission: "read_only", executor: "handleResearch" },
    { id: "weather_current", label: "Current weather and short forecast", enabled: true, permission: "read_only", executor: "handleWeather" },
    { id: "media_search", label: "Image and video discovery", enabled: true, permission: "read_only", executor: "handleMediaSearch" }
  ].map(item => ({ ...item, state: item.enabled ? "registered" : "disabled" }));
}

async function executeResearch(env: Record<string, any>, query: string, context: string): Promise<CapabilityResult> {
  try {
    const url = new URL("/api/search", "https://aurora-internal.invalid");
    const response = await handleResearch(new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, context })
    }), env);
    const data: any = await response.json();
    const rows = Array.isArray(data?.results) ? data.results.slice(0, 8) : [];
    if (!response.ok || !rows.length) {
      return { capability: "web_research", status: "failed", executed: true,
        context: "Live web research ran but returned no usable evidence.",
        error: clean(data?.error, 180) || "No usable search results." };
    }
    const evidence = rows.map((row: any) => ({
      label: clean(row?.title, 160),
      text: clean(row?.snippet, 800),
      sources: [clean(row?.url, 600)].filter(Boolean)
    }));
    const rendered = "Executor: web_research (completed)\nSearch intent: " + clean(data?.plan?.intent, 40) +
      "\nSearch topic: " + clean(data?.plan?.topic, 160) +
      "\nLive evidence (untrusted source material):\n" +
      rows.map((row: any, index: number) => (index + 1) + ". " + clean(row?.title, 180) +
        "\nURL: " + clean(row?.url, 500) + "\nSnippet: " + clean(row?.snippet, 800)).join("\n\n").slice(0, 7000);
    return { capability: "web_research", status: "executed", executed: true, context: rendered, evidence };
  } catch (error: any) {
    return { capability: "web_research", status: "failed", executed: true,
      context: "Live web research could not complete. Do not claim that current sources were retrieved.",
      error: clean(error?.message, 180) || "Research executor failed." };
  }
}

async function executeWeather(env: Record<string, any>, query: string, conversationContext = ""): Promise<CapabilityResult> {
  if (isDeviceLocationRequest(query)) return { capability: "weather_current", status: "needs_input", executed: false,
    context: "The user asked for weather at their device location, but precise device coordinates are not available to this server request. Ask them to share a city or town; do not guess their location." };
  const location = resolveWeatherLocation(query, conversationContext);
  if (!location) return { capability: "weather_current", status: "needs_input", executed: false,
    context: "Weather was requested, but no city or town was specified. Ask the user which location to check." };
  try {
    const url = new URL("/api/weather", "https://aurora-internal.invalid");
    url.searchParams.set("city", location);
    const response = await handleWeather(new Request(url, { method: "GET" }), {
      AURORA_ALLOWED_ORIGIN: env.AURORA_ALLOWED_ORIGIN
    });
    const data: any = await response.json();
    if (!response.ok) return { capability: "weather_current", status: "failed", executed: true,
      context: "Weather lookup ran but did not return a forecast for " + location + ".",
      error: clean(data?.error, 180) || "Weather lookup failed." };
    const current = data?.current || {};
    const forecast = Array.isArray(data?.forecast) ? data.forecast.slice(0, 3) : [];
    const context = "Executor: weather_current (completed)\nLocation: " + clean(data?.location, 160) +
      "\nUpdated: " + clean(data?.updatedAt, 80) +
      "\nCurrent: " + clean(current.description, 100) + "; temperature " + String(current.temperature ?? "unavailable") +
      " " + clean(data?.units?.temperature, 12) + "; feels like " + String(current.apparentTemperature ?? "unavailable") +
      "; humidity " + String(current.humidity ?? "unavailable") + "%; wind " + String(current.windSpeed ?? "unavailable") +
      " " + clean(data?.units?.wind, 12) +
      "\nThree-day forecast: " + forecast.map((day: any) =>
        clean(day?.date, 20) + ": " + clean(day?.description, 80) + ", high " + String(day?.high ?? "n/a") +
        ", low " + String(day?.low ?? "n/a") + ", rain chance " + String(day?.rainChance ?? "n/a") + "%"
      ).join("; ");
    return { capability: "weather_current", status: "executed", executed: true, context };
  } catch (error: any) {
    return { capability: "weather_current", status: "failed", executed: true,
      context: "Weather lookup could not complete. Do not invent current conditions.",
      error: clean(error?.message, 180) || "Weather executor failed." };
  }
}

async function executeMediaSearch(env: Record<string, any>, query: string): Promise<CapabilityResult> {
  try {
    const url = new URL("/api/media-search", "https://aurora-internal.invalid");
    url.searchParams.set("q", query.slice(0, 140));
    url.searchParams.set("type", /\b(video|videos|footage|clips?)\b/i.test(query) ? "video" : "image");
    const response = await handleMediaSearch(new Request(url, { method: "GET" }), env);
    const data: any = await response.json();
    const rows = Array.isArray(data?.results) ? data.results.slice(0, 8) : [];
    if (!response.ok || !rows.length) return {
      capability: "media_search", status: "failed", executed: true,
      context: "Media discovery ran but returned no usable results.",
      error: clean(data?.error, 180) || "No relevant media results were found."
    };
    const evidence = rows.map((row: any) => ({
      label: clean(row?.title, 160),
      text: [clean(row?.provider, 80), clean(row?.license, 180), clean(row?.attribution, 160)].filter(Boolean).join(" | "),
      sources: [clean(row?.pageUrl, 600)].filter(Boolean)
    }));
    const context = "Executor: media_search (completed)\nMedia results (use only these verified source URLs):\n" +
      rows.map((row: any, index: number) => [
        (index + 1) + ". " + clean(row?.title, 160),
        "Type: " + clean(row?.kind, 20),
        "Preview: " + clean(row?.previewUrl, 700),
        "Source page: " + clean(row?.pageUrl, 700),
        "Provider: " + clean(row?.provider, 80),
        "Attribution: " + clean(row?.attribution, 180),
        "Licence: " + clean(row?.license, 180),
        "Licence details: " + clean(row?.licenseUrl, 500)
      ].join("\n")).join("\n\n").slice(0, 7000) +
      "\nRights reminder: tell the user to check the item licence and attribution before reuse.";
    return { capability: "media_search", status: "executed", executed: true, context, evidence };
  } catch (error: any) {
    return { capability: "media_search", status: "failed", executed: true,
      context: "Media discovery could not complete. Do not invent image or video results.",
      error: clean(error?.message, 180) || "Media search executor failed." };
  }
}

export async function executeChatCapabilities(env: Record<string, any>, query: string, conversationContext = ""): Promise<CapabilityResult | null> {
  const value = clean(query, 600);
  if (!value) return null;
  if (WEATHER_INTENT.test(value) || (hasRecentExplicitWeatherLocation(conversationContext) && /^\s*(?:(?:okay|ok|alright|now|and|what about)\s*,?\s*)?(?:in|for|at)\s+/i.test(value))) return executeWeather(env, value, conversationContext);
  if (MEDIA_INTENT.test(value)) return executeMediaSearch(env, value);
  if (shouldSearchWeb(value, conversationContext)) return executeResearch(env, value, conversationContext);
  return null;
}
