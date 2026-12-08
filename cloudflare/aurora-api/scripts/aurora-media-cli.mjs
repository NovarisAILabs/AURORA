#!/usr/bin/env node
import process from "node:process";

const VERSION = "1.0.0";
const DEFAULT_URL = "https://aurora-api.schoolershubit5.workers.dev";
const palette = process.stdout.isTTY ? {
  reset: "\\u001b[0m", bold: "\\u001b[1m", dim: "\\u001b[2m",
  green: "\\u001b[32m", yellow: "\\u001b[33m", red: "\\u001b[31m", cyan: "\\u001b[36m"
} : Object.fromEntries(["reset","bold","dim","green","yellow","red","cyan"].map(key => [key, ""]));

function paint(color, value) { return palette[color] + value + palette.reset; }
function line(value = "") { process.stdout.write(value + "\\n"); }
function help() {
  line(paint("bold", "AURORA Media CLI") + paint("dim", " v" + VERSION));
  line("Free-first federated image and media discovery for AURORA.\\n");
  line(paint("bold", "Usage"));
  line("  npm run aurora:media -- <command> [options]\\n");
  line(paint("bold", "Commands"));
  line("  providers                 Show configured and free providers");
  line("  search <query>            Search images (default)");
  line("  search <query> --type video");
  line("  doctor                    Check Worker health and media route");
  line("  help                      Show this help\\n");
  line(paint("bold", "Options"));
  line("  --url <https://...>       Worker origin (or AURORA_WORKER_URL)");
  line("  --type <image|video|all>  Media type (default: image)");
  line("  --limit <1-30>            Maximum results (default: 12)");
  line("  --json                    Print raw JSON response");
  line("  --version                 Print CLI version\\n");
  line(paint("dim", "No paid API keys are required for the free provider set."));
}

function parseArgs(args) {
  const options = { type: "image", limit: 12, json: false, url: process.env.AURORA_WORKER_URL || DEFAULT_URL };
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--json") options.json = true;
    else if (arg === "--url" || arg === "--type" || arg === "--limit") {
      const value = args[++i];
      if (!value) throw new Error("Missing value for " + arg);
      if (arg === "--url") options.url = value;
      if (arg === "--type") options.type = value;
      if (arg === "--limit") options.limit = Number(value);
    } else if (arg.startsWith("--")) throw new Error("Unknown option: " + arg);
    else positional.push(arg);
  }
  if (!["image", "video", "all"].includes(options.type)) throw new Error("--type must be image, video, or all");
  if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 30) throw new Error("--limit must be an integer from 1 to 30");
  const parsed = new URL(options.url);
  if (parsed.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(parsed.hostname)) {
    throw new Error("Worker URL must use HTTPS (HTTP is allowed only for localhost).");
  }
  options.url = parsed.origin;
  return { options, positional };
}

async function requestJson(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "AURORA-Media-CLI/" + VERSION },
    signal: AbortSignal.timeout(20000)
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error("Worker returned a non-JSON response (HTTP " + response.status + ")."); }
  if (!response.ok) throw new Error(data.error || "Worker request failed (HTTP " + response.status + ").");
  return data;
}

const providers = [
  ["Openverse", "Free / anonymous"],
  ["NASA Images", "Free / no key"],
  ["Library of Congress", "Free / no key"],
  ["Wikimedia Commons", "Free / no key"],
  ["Internet Archive", "Free / no key"],
  ["Brave Search", "Optional / paid plan"],
  ["Pexels", "Optional / API key"],
  ["Unsplash", "Optional / API key"]
];

async function showProviders(options) {
  const data = await requestJson(options.url + "/api/media-search?mode=providers");
  if (options.json) return line(JSON.stringify(data, null, 2));
  line(paint("bold", "AURORA media providers") + paint("dim", "  " + options.url));
  line("");
  for (const [label, tier] of providers) {
    const key = ({ "NASA Images": "nasa", "Library of Congress": "libraryOfCongress" })[label] ||
      label === "Wikimedia Commons" ? "wikimediaCommons" :
      label === "Internet Archive" ? "internetArchive" :
      label === "Brave Search" ? "brave" :
      label === "Openverse" ? "openverse" :
      label === "Pexels" ? "pexels" : "unsplash";
    const enabled = Boolean(data.providers?.[key]);
    const state = enabled ? paint("green", "AVAILABLE") : paint("dim", "NOT CONFIGURED");
    line("  " + label.padEnd(24) + state + paint("dim", "  " + tier));
  }
  line("");
  line(paint("green", "Free-first mode is active.") + " Paid credentials are optional.");
}

async function doctor(options) {
  const [health, media] = await Promise.all([
    requestJson(options.url + "/health"),
    requestJson(options.url + "/api/media-search?mode=providers")
  ]);
  if (options.json) return line(JSON.stringify({ health, media }, null, 2));
  line(paint("bold", "AURORA Media Doctor"));
  line("Worker: " + options.url);
  line("Health: " + paint("green", health.status || health.ok || "reachable"));
  line("Media strategy: " + paint("green", media.strategy || "free-first"));
  line("Providers: " + Object.values(media.providers || {}).filter(Boolean).length + " available");
  line(paint("dim", "This is a connectivity/configuration check, not a guarantee that every upstream source is online."));
}

async function search(query, options) {
  if (query.length < 2) throw new Error("Please provide a search query of at least 2 characters.");
  const url = new URL(options.url + "/api/media-search");
  url.searchParams.set("q", query);
  url.searchParams.set("type", options.type);
  const data = await requestJson(url.toString());
  if (options.json) return line(JSON.stringify(data, null, 2));
  line(paint("bold", "AURORA Media Search") + "  " + paint("cyan", query));
  line(paint("dim", "Mode: " + options.type + " · Results: " + Math.min(options.limit, data.results?.length || 0)));
  if (data.failedProviders?.length) line(paint("yellow", "Some providers did not respond: " + data.failedProviders.join(", ")));
  const results = (data.results || []).slice(0, options.limit);
  if (!results.length) return line(paint("yellow", "No results returned. Try a broader search or run: npm run aurora:media -- doctor"));
  results.forEach((item, index) => {
    line("");
    line(paint("bold", String(index + 1).padStart(2, "0") + ". " + (item.title || "Untitled")));
    line("    Provider: " + (item.provider || "Unknown"));
    if (item.attribution) line("    Credit:   " + item.attribution);
    if (item.license) line("    Rights:   " + item.license);
    if (item.pageUrl) line("    Source:   " + item.pageUrl);
    if (item.previewUrl) line("    Preview:  " + item.previewUrl);
  });
  if (data.rightsNotice) line("\\n" + paint("dim", data.rightsNotice));
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--version") || args[0] === "-v") return line(VERSION);
  const command = args[0] || "help";
  if (["help", "--help", "-h"].includes(command)) return help();
  const { options, positional } = parseArgs(args.slice(1));
  if (command === "providers") return showProviders(options);
  if (command === "doctor") return doctor(options);
  if (command === "search") return search(positional.join(" ").trim(), options);
  throw new Error("Unknown command: " + command + ". Run the CLI with help.");
}

main().catch(error => {
  line(paint("red", "Error: ") + (error?.message || String(error)));
  process.exitCode = 1;
});
