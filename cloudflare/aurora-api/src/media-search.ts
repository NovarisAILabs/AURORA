interface MediaSearchEnv {
  [key: string]: any;
  AURORA_ALLOWED_ORIGIN?: string;
  BRAVE_SEARCH_API_KEY?: string;
  PEXELS_API_KEY?: string;
  UNSPLASH_ACCESS_KEY?: string;
}

type MediaKind = "image" | "video";
type ProviderJob = { id: string; run: () => Promise<any[]> };

const clean = (value: unknown, max = 180): string =>
  String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function safeHttpsUrl(value: unknown): string {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function corsHeaders(request: Request, env: MediaSearchEnv): Headers {
  const origin = request.headers.get("Origin") || "";
  const configured = (env.AURORA_ALLOWED_ORIGIN || "").split(",")
    .map((value: string) => value.trim().replace(/\/+$/, "")).filter(Boolean);
  const allowed = new Set([
    new URL(request.url).origin, "https://localhost", "http://localhost",
    "capacitor://localhost", "ionic://localhost", "https://aurora-ten-gold.vercel.app", ...configured
  ]);
  let preview = false;
  try {
    const parsed = new URL(origin);
    preview = parsed.protocol === "https:" &&
      /^aurora-[a-z0-9-]+-smart-bm\.vercel\.app$/i.test(parsed.hostname);
  } catch {}
  const headers = new Headers({
    "Vary": "Origin", "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
    "Access-Control-Max-Age": "86400"
  });
  if (origin && (allowed.has(origin) || preview)) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function json(body: unknown, headers: Headers, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function metadataText(value: any): string {
  return clean(value && typeof value === "object" ? value.value : value);
}

function normalizedImage(
  provider: string, title: unknown, preview: unknown, original: unknown, page: unknown,
  attribution: unknown, license: unknown, licenseUrl?: unknown, id?: unknown
): any | null {
  const previewUrl = safeHttpsUrl(preview);
  const downloadUrl = safeHttpsUrl(original) || previewUrl;
  const pageUrl = safeHttpsUrl(page);
  if (!previewUrl || !downloadUrl) return null;
  return {
    id: provider.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ":" + clean(id || downloadUrl, 300),
    title: clean(title) || "Image result", kind: "image", mimeType: "image/*",
    previewUrl, downloadUrl, pageUrl: pageUrl || previewUrl, provider, retrievedAt: new Date().toISOString(),
    attribution: clean(attribution) || "See source page",
    license: clean(license) || "Usage rights not verified; check source terms",
    licenseUrl: safeHttpsUrl(licenseUrl), downloadable: Boolean(original && safeHttpsUrl(original))
  };
}

async function commonsSearch(query: string, type: string): Promise<any[]> {
  const params = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6",
    gsrwhat: "text", gsrlimit: "20", prop: "imageinfo",
    iiprop: "url|mime|extmetadata", iiurlwidth: "640", format: "json", origin: "*"
  });
  const response = await fetch("https://commons.wikimedia.org/w/api.php?" + params, {
    headers: { Accept: "application/json", "User-Agent": "AURORA/1.0 (media discovery)" },
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error("Wikimedia Commons returned HTTP " + response.status);
  const data: any = await response.json();
  return Object.values(data?.query?.pages || {}).map((page: any) => {
    const info = page.imageinfo?.[0] || {};
    const mime = String(info.mime || "").toLowerCase();
    if (!/^(image|video)\//.test(mime) ||
        (type === "video" && !mime.startsWith("video/")) ||
        (type === "image" && !mime.startsWith("image/"))) return null;
    const downloadUrl = safeHttpsUrl(info.url);
    const previewUrl = safeHttpsUrl(info.thumburl || info.url);
    if (!downloadUrl || !previewUrl) return null;
    const meta = info.extmetadata || {};
    return {
      id: "commons:" + downloadUrl,
      title: clean(String(page.title || "").replace(/^File:/, "")) || "Commons media",
      kind: mime.startsWith("video/") ? "video" : "image", mimeType: mime,
      previewUrl, downloadUrl, retrievedAt: new Date().toISOString(),
      pageUrl: "https://commons.wikimedia.org/wiki/" + encodeURIComponent(page.title || ""),
      provider: "Wikimedia Commons",
      license: metadataText(meta.LicenseShortName) || "Check source licence",
      licenseUrl: safeHttpsUrl(meta.LicenseUrl?.value || ""),
      attribution: metadataText(meta.Artist) || "See original file page",
      description: metadataText(meta.ImageDescription) || metadataText(meta.ObjectName),
      downloadable: true
    };
  }).filter(Boolean);
}

async function openverseImageSearch(query: string): Promise<any[]> {
  const params = new URLSearchParams({ q: query, page_size: "20" });
  const response = await fetch("https://api.openverse.org/v1/images/?" + params, {
    headers: { Accept: "application/json", "User-Agent": "AURORA/1.0 (free media discovery)" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Openverse returned HTTP " + response.status);
  const data: any = await response.json();
  return (Array.isArray(data?.results) ? data.results : []).map((item: any) =>
    normalizedImage(
      "Openverse", item.title, item.thumbnail || item.url, item.url,
      item.foreign_landing_url, item.creator,
      [item.license, item.license_version].filter(Boolean).join(" "),
      item.license_url, item.id
    )
  ).filter(Boolean);
}

async function nasaImageSearch(query: string): Promise<any[]> {
  const params = new URLSearchParams({ q: query, media_type: "image", page_size: "20" });
  const response = await fetch("https://images-api.nasa.gov/search?" + params, {
    headers: { Accept: "application/json", "User-Agent": "AURORA/1.0 (NASA media discovery)" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("NASA Images returned HTTP " + response.status);
  const data: any = await response.json();
  return (Array.isArray(data?.collection?.items) ? data.collection.items : []).map((item: any) => {
    const meta = item.data?.[0] || {};
    const image = (Array.isArray(item.links) ? item.links : []).find((link: any) => link.render === "image") || item.links?.[0];
    return normalizedImage(
      "NASA Image and Video Library", meta.title, image?.href, image?.href,
      meta.nasa_id ? "https://images.nasa.gov/details/" + encodeURIComponent(meta.nasa_id) : "",
      [meta.photographer, meta.center].filter(Boolean).join(" / "),
      "NASA media usage guidance; verify third-party credits and source notes",
      "", meta.nasa_id || image?.href
    );
  }).filter(Boolean);
}

async function libraryOfCongressImageSearch(query: string): Promise<any[]> {
  const params = new URLSearchParams({ q: query, fo: "json", c: "20" });
  const response = await fetch("https://www.loc.gov/photos/?" + params, {
    headers: { Accept: "application/json", "User-Agent": "AURORA/1.0 (Library of Congress discovery)" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Library of Congress returned HTTP " + response.status);
  const data: any = await response.json();
  return (Array.isArray(data?.results) ? data.results : []).map((item: any) => {
    const image = Array.isArray(item.image_url) ? item.image_url[0] : item.image_url;
    return normalizedImage(
      "Library of Congress", item.title, image, image, item.url,
      Array.isArray(item.contributor) ? item.contributor.join(", ") : item.contributor,
      item.rights || item.access_restricted || "Check item rights statement",
      "", item.id || item.url
    );
  }).filter(Boolean);
}

async function archiveImageSearch(query: string): Promise<any[]> {
  const params = new URLSearchParams({
    q: query + " AND mediatype:image", "fl[]": "identifier,title,creator,licenseurl,rights",
    rows: "12", page: "1", output: "json"
  });
  const response = await fetch("https://archive.org/advancedsearch.php?" + params, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error("Internet Archive image search returned HTTP " + response.status);
  const docs = (await response.json() as any)?.response?.docs || [];
  return docs.map((item: any) => {
    const id = String(item.identifier || "").replace(/[^A-Za-z0-9._-]/g, "");
    if (!id) return null;
    return normalizedImage(
      "Internet Archive", item.title || id,
      "https://archive.org/services/img/" + encodeURIComponent(id),
      "https://archive.org/services/img/" + encodeURIComponent(id),
      "https://archive.org/details/" + encodeURIComponent(id),
      item.creator, item.licenseurl || item.rights || "Check item details and rights",
      item.licenseurl, id
    );
  }).filter(Boolean);
}

async function archiveVideoSearch(query: string): Promise<any[]> {
  const searchUrl = "https://archive.org/advancedsearch.php?q=" +
    encodeURIComponent(query + " AND mediatype:movies") +
    "&fl[]=identifier,title,mediatype&rows=8&page=1&output=json";
  const response = await fetch(searchUrl, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error("Internet Archive video search returned HTTP " + response.status);
  const docs = (await response.json() as any)?.response?.docs || [];
  const items = await Promise.all(docs.slice(0, 6).map(async (doc: any) => {
    const id = String(doc.identifier || "").replace(/[^A-Za-z0-9._-]/g, "");
    if (!id) return null;
    try {
      const metadataResponse = await fetch("https://archive.org/metadata/" + encodeURIComponent(id), {
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(7000)
      });
      if (!metadataResponse.ok) return null;
      const metadata: any = await metadataResponse.json();
      const files = Array.isArray(metadata.files) ? metadata.files : [];
      const file = files.find((entry: any) => /\.(mp4|webm|mov)$/i.test(String(entry.name || "")) &&
        !String(entry.source || "").includes("derivative"));
      if (!file || typeof file.name !== "string" || file.name.length > 500 ||
          file.name.startsWith("/") || file.name.split("/").some((part: string) => part === "." || part === "..")) return null;
      const encodedPath = file.name.split("/").map(encodeURIComponent).join("/");
      const downloadUrl = safeHttpsUrl("https://archive.org/download/" + encodeURIComponent(id) + "/" + encodedPath);
      if (!downloadUrl) return null;
      return {
        id: "archive:" + id, title: clean(doc.title) || id, kind: "video",
        mimeType: /\.webm$/i.test(file.name) ? "video/webm" : "video/mp4",
        previewUrl: "https://archive.org/services/img/" + encodeURIComponent(id), downloadUrl,
        pageUrl: "https://archive.org/details/" + encodeURIComponent(id),
        provider: "Internet Archive",
        license: clean(metadata.metadata?.licenseurl || metadata.metadata?.rights || "Check item rights and usage terms"),
        licenseUrl: safeHttpsUrl(metadata.metadata?.licenseurl || ""),
        attribution: clean(metadata.metadata?.creator || "See item details"), downloadable: true
      };
    } catch { return null; }
  }));
  return items.filter(Boolean);
}

function imageItem(input: any, provider: string, fallbackTitle: string, preview: unknown, original: unknown,
  page: unknown, attribution: string, license: string): any | null {
  return normalizedImage(provider, input?.title || fallbackTitle, preview, original, page, attribution, license);
}

async function braveImageSearch(query: string, env: MediaSearchEnv): Promise<any[]> {
  if (!env.BRAVE_SEARCH_API_KEY) return [];
  const params = new URLSearchParams({ q: query, count: "20", safesearch: "strict", search_lang: "en" });
  const response = await fetch("https://api.search.brave.com/res/v1/images/search?" + params, {
    headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_SEARCH_API_KEY },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Brave image search returned HTTP " + response.status);
  const data: any = await response.json();
  return (Array.isArray(data?.results) ? data.results : []).map((item: any) => imageItem(
    item, "Brave Search", item.title, item.thumbnail?.src || item.thumbnail?.original,
    item.properties?.url || item.thumbnail?.original, item.url,
    item.meta_url?.hostname || item.source || "See source page",
    "Usage rights not verified; check the original source"
  )).filter(Boolean);
}

async function pexelsImageSearch(query: string, env: MediaSearchEnv): Promise<any[]> {
  if (!env.PEXELS_API_KEY) return [];
  const params = new URLSearchParams({ query, per_page: "20", orientation: "landscape" });
  const response = await fetch("https://api.pexels.com/v1/search?" + params, {
    headers: { Authorization: env.PEXELS_API_KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Pexels returned HTTP " + response.status);
  const data: any = await response.json();
  return (Array.isArray(data?.photos) ? data.photos : []).map((item: any) => imageItem(
    item, "Pexels", item.alt || "Pexels photograph", item.src?.large || item.src?.medium,
    item.src?.original || item.src?.large, item.url,
    item.photographer ? item.photographer + " / Pexels" : "Pexels",
    "Pexels licence; verify current terms"
  )).filter(Boolean);
}

async function unsplashImageSearch(query: string, env: MediaSearchEnv): Promise<any[]> {
  if (!env.UNSPLASH_ACCESS_KEY) return [];
  const params = new URLSearchParams({ query, per_page: "20", content_filter: "high" });
  const response = await fetch("https://api.unsplash.com/search/photos?" + params, {
    headers: { Authorization: "Client-ID " + env.UNSPLASH_ACCESS_KEY, "Accept-Version": "v1" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Unsplash returned HTTP " + response.status);
  const data: any = await response.json();
  return (Array.isArray(data?.results) ? data.results : []).map((item: any) => imageItem(
    item, "Unsplash", item.alt_description || item.description || "Unsplash photograph",
    item.urls?.regular || item.urls?.small, item.urls?.full || item.urls?.regular,
    item.links?.html, (item.user?.name || "Photographer") + " / Unsplash",
    "Unsplash licence; follow API attribution and hotlinking requirements"
  )).filter(Boolean);
}

function searchTokens(query: string): string[] {
  const stop = new Set(["the", "a", "an", "and", "or", "of", "in", "on", "for", "with", "to"]);
  return query.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/).filter(token => token.length > 2 && !stop.has(token));
}

const ARCHITECTURE_TERMS = new Set([
  "architecture", "architectural", "building", "buildings", "structure", "structures",
  "house", "houses", "mosque", "palace", "chapel", "settlement", "village", "hut",
  "compound", "monument", "heritage", "vernacular", "tower", "fort", "temple",
  "cathedral", "street", "waterfront", "gallery", "ruins", "pyramid", "castle",
  "urban", "historic", "traditional", "adobe", "mudbrick", "ksar", "medina",
  "koutammakou", "lamu"
]);
const WILDLIFE_TERMS = new Set([
  "penguin", "penguins", "elephant", "elephants", "leopard", "leopards", "buffalo",
  "spoonbill", "toad", "toads", "turtle", "turtles", "daisy", "daisies", "bird",
  "birds", "animal", "animals", "wildlife", "fish", "snake", "snakes", "insect",
  "insects", "mammal", "mammals"
]);
const BIOLOGY_TERMS = new Set([
  "amoeba", "amoebae", "proteus", "microorganism", "microorganisms", "protozoa", "protozoan",
  "microscopy", "microscope", "microscopic", "pseudopod", "pseudopodia", "cytoplasm",
  "vacuole", "nucleus", "unicellular", "single-celled", "cell", "cells", "organism",
  "organisms", "bacteria", "bacterium", "paramecium", "euglena", "protist", "protists",
  "biology", "biological", "microbe", "microbes", "flagellum", "flagella"
]);
const BIOLOGY_EXCLUSIONS = new Set([
  "music", "store", "stores", "shop", "record", "records", "facade", "people", "car",
  "concert", "album", "vinyl", "retail", "shopping"
]);
const AFRICA_TERMS = new Set([
  "africa", "african", "nigeria", "ghana", "togo", "kenya", "senegal", "mali",
  "ethiopia", "morocco", "egypt", "algeria", "tunisia", "niger", "chad",
  "cameroon", "congo", "uganda", "tanzania", "zambia", "zimbabwe", "botswana",
  "namibia", "angola", "mozambique", "rwanda", "burundi", "gambia", "guinea",
  "sierra", "liberia", "ivory", "coast", "benin", "burkina", "mauritania",
  "sudan", "somalia", "eritrea", "djibouti", "malawi", "lesotho", "eswatini",
  "cape", "verde", "madagascar", "south", "african"
]);

function relevanceScore(item: any, tokens: string[]): number {
  if (!tokens.length) return 1;
  const haystack = [item.title, item.description, item.attribution]
    .map((value: unknown) => String(value || "").toLowerCase())
    .join(" ").normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ");
  const words = new Set(haystack.split(/\s+/).filter(Boolean));
  const biologyIntent = tokens.some(token => BIOLOGY_TERMS.has(token));
  if (biologyIntent) {
    const hasBiologyContext = [...BIOLOGY_TERMS].some(term => words.has(term));
    const hasOffTopicContext = [...BIOLOGY_EXCLUSIONS].some(term => words.has(term));
    // "Amoeba" is also a music-store name. Reject commercial results unless
    // they independently contain clear biological/scientific context.
    if (hasOffTopicContext && ![...BIOLOGY_TERMS].some(term => term !== "amoeba" && words.has(term))) return 0;
    if (!hasBiologyContext) return 0;
    const matched = tokens.filter(token => words.has(token) || haystack.includes(token)).length;
    return Math.max(0.72, matched / tokens.length);
  }
  const architectureIntent = tokens.some(token => token === "architecture" || token === "architectural");
  if (architectureIntent) {
    if ([...WILDLIFE_TERMS].some(term => words.has(term))) return 0;
    const builtEnvironmentMatch = [...ARCHITECTURE_TERMS].some(term => words.has(term));
    if (!builtEnvironmentMatch) return 0;
    const geographyIntent = tokens.some(token => AFRICA_TERMS.has(token));
    const geographyMatch = [...AFRICA_TERMS].some(term => words.has(term));
    return geographyIntent && geographyMatch ? 1 : geographyIntent ? 0.72 : 0.9;
  }
  const matched = tokens.filter(token => words.has(token) || haystack.includes(token)).length;
  return matched / tokens.length;
}

function expandedQueries(query: string): string[] {
  const normalized = query.trim().replace(/\s+/g, " ");
  const tokens = searchTokens(normalized);
  const isBiology = tokens.some(token => BIOLOGY_TERMS.has(token));
  if (isBiology) {
    const variants = [
      normalized,
      normalized + " microorganism",
      normalized + " microscopy",
      normalized + " scientific illustration"
    ];
    return [...new Set(variants)].filter(value => value.length >= 2);
  }
  const isArchitecture = tokens.some(token => token === "architecture" || token === "architectural");
  if (isArchitecture) {
    const region = tokens.filter(token => AFRICA_TERMS.has(token)).join(" ");
    const variants = [
      normalized,
      [region, "buildings"].filter(Boolean).join(" "),
      [region, "traditional architecture"].filter(Boolean).join(" ")
    ];
    return [...new Set(variants)].filter(value => value.length >= 2);
  }
  return [normalized];
}

async function searchProviderVariants(query: string, search: (term: string) => Promise<any[]>): Promise<any[]> {
  const variants = expandedQueries(query);
  const settled = await Promise.allSettled(variants.map(term => search(term)));
  const results = settled.flatMap(result => result.status === "fulfilled" ? result.value : []);
  if (!results.length) {
    const failure = settled.find(result => result.status === "rejected") as PromiseRejectedResult | undefined;
    if (failure) throw failure.reason;
  }
  return results;
}

function providerStatus(env: MediaSearchEnv) {
  return {
    openverse: true, nasa: true, libraryOfCongress: true,
    wikimediaCommons: true, internetArchive: true,
    brave: Boolean(env.BRAVE_SEARCH_API_KEY),
    pexels: Boolean(env.PEXELS_API_KEY),
    unsplash: Boolean(env.UNSPLASH_ACCESS_KEY)
  };
}

type MediaIntent = "biology" | "architecture" | "nature" | "space" | "historical" | "video" | "general";

function classifyMediaIntents(query: string, type: string): MediaIntent[] {
  if (type === "video") return ["video"];
  const tokens = new Set(searchTokens(query));
  const intents: MediaIntent[] = [];
  const has = (...terms: string[]) => terms.some(term => tokens.has(term));

  if (has(...BIOLOGY_TERMS)) intents.push("biology");
  if (has("architecture", "architectural", "building", "buildings", "mosque", "palace", "house", "heritage")) intents.push("architecture");
  if (has("space", "nasa", "planet", "planets", "galaxy", "galaxies", "nebula", "astronomy", "moon", "mars", "earth", "satellite")) intents.push("space");
  if (has("historic", "historical", "archive", "archives", "vintage", "documentary", "manuscript", "newspaper", "old", "history")) intents.push("historical");
  if (has("animal", "animals", "wildlife", "nature", "bird", "birds", "elephant", "leopard", "forest", "ocean", "flower", "flowers", "plant", "plants")) intents.push("nature");
  if (has("video", "videos", "footage", "clip", "clips", "film", "films")) intents.push("video");

  return intents.length ? intents : ["general"];
}

function providerPlan(intents: MediaIntent[]): { primary: string[]; fallback: string[]; target: number } {
  const plans: Record<MediaIntent, { primary: string[]; fallback: string[]; target: number }> = {
    biology: { primary: ["wikimediaCommons", "openverse"], fallback: ["libraryOfCongress", "internetArchive", "brave"], target: 6 },
    architecture: { primary: ["wikimediaCommons", "openverse", "unsplash"], fallback: ["libraryOfCongress", "pexels", "internetArchive", "brave"], target: 7 },
    nature: { primary: ["unsplash", "pexels", "openverse"], fallback: ["wikimediaCommons", "nasa", "internetArchive", "brave"], target: 8 },
    space: { primary: ["nasa", "wikimediaCommons", "openverse"], fallback: ["unsplash", "libraryOfCongress", "internetArchive", "brave"], target: 7 },
    historical: { primary: ["libraryOfCongress", "wikimediaCommons", "internetArchive"], fallback: ["openverse", "unsplash", "brave", "pexels"], target: 7 },
    video: { primary: ["wikimediaCommonsVideos", "internetArchiveVideos"], fallback: [], target: 4 },
    general: { primary: ["unsplash", "pexels", "openverse", "wikimediaCommons"], fallback: ["libraryOfCongress", "internetArchive", "brave"], target: 8 }
  };
  const selected = intents.map(intent => plans[intent]);
  return {
    primary: [...new Set(selected.flatMap(plan => plan.primary))],
    fallback: [...new Set(selected.flatMap(plan => plan.fallback))].filter(id =>
      !selected.some(plan => plan.primary.includes(id))),
    target: Math.max(...selected.map(plan => plan.target))
  };
}

function providerJobRegistry(query: string, type: string, env: MediaSearchEnv): ProviderJob[] {
  const jobs: ProviderJob[] = [];
  if (type !== "video") jobs.push(
    { id: "wikimediaCommons", run: () => searchProviderVariants(query, term => commonsSearch(term, "image")) }
  );
  if (type !== "image") jobs.push(
    { id: "wikimediaCommonsVideos", run: () => searchProviderVariants(query, term => commonsSearch(term, "video")) }
  );
  jobs.push(
    { id: "openverse", run: () => searchProviderVariants(query, openverseImageSearch) },
    { id: "nasa", run: () => searchProviderVariants(query, nasaImageSearch) },
    { id: "libraryOfCongress", run: () => searchProviderVariants(query, libraryOfCongressImageSearch) },
    { id: "internetArchive", run: () => searchProviderVariants(query, archiveImageSearch) }
  );
  if (env.BRAVE_SEARCH_API_KEY) jobs.push({ id: "brave", run: () => searchProviderVariants(query, term => braveImageSearch(term, env)) });
  if (env.PEXELS_API_KEY) jobs.push({ id: "pexels", run: () => searchProviderVariants(query, term => pexelsImageSearch(term, env)) });
  if (env.UNSPLASH_ACCESS_KEY) jobs.push({ id: "unsplash", run: () => searchProviderVariants(query, term => unsplashImageSearch(term, env)) });
  if (type === "video" || type === "all") jobs.push({ id: "internetArchiveVideos", run: () => archiveVideoSearch(query) });
  return jobs;
}

function rankMediaResults(results: any[], query: string): any[] {
  const tokens = searchTokens(query);
  const biologyIntent = tokens.some(token => BIOLOGY_TERMS.has(token));
  const threshold = biologyIntent ? 0.65 : tokens.some(token => token === "architecture" || token === "architectural") ? 0.7 : (tokens.length > 1 ? 0.5 : 1);
  const seen = new Set<string>();
  return results
    .map((item: any) => ({ ...item, relevanceScore: relevanceScore(item, tokens) }))
    .filter((item: any) => item.relevanceScore >= threshold)
    .sort((a: any, b: any) => b.relevanceScore - a.relevanceScore)
    .filter((item: any) => {
      const key = item.downloadUrl || item.pageUrl || item.id;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}


export async function handleMediaSearch(request: Request, env: MediaSearchEnv): Promise<Response> {
  const headers = corsHeaders(request, env);
  const origin = request.headers.get("Origin") || "";
  if (origin && !headers.has("Access-Control-Allow-Origin")) return json({ error: "Origin not allowed." }, headers, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") {
    headers.set("Allow", "GET, OPTIONS");
    return json({ error: "Use GET." }, headers, 405);
  }
  const url = new URL(request.url);
  if (url.searchParams.get("mode") === "providers") {
    return json({ providers: providerStatus(env), keyHandling: "server-side-only",
      strategy: "free-first", fallback: "intent-routed-adaptive" }, headers);
  }
  const query = (url.searchParams.get("q") || "").trim().slice(0, 140);
  const requestedType = url.searchParams.get("type") || "all";
  const type = (["all", "image", "video"].includes(requestedType) ? requestedType : "all") as "all" | MediaKind;
  if (query.length < 2) return json({ error: "Describe the image or video you need." }, headers, 400);

  const intents = classifyMediaIntents(query, type);
  const plan = providerPlan(intents);
  const registry = new Map(providerJobRegistry(query, type, env).map(job => [job.id, job]));
  const selectedPrimary = plan.primary.filter(id => registry.has(id));
  const selectedFallback = plan.fallback.filter(id => registry.has(id));
  // Video providers are selected only when the query explicitly asks for video/footage.
  const attempted: string[] = [];
  const providerErrors: Array<{ provider: string; error: string }> = [];
  let results: any[] = [];

  const runStage = async (ids: string[]) => {
    const stageJobs = ids.map(id => registry.get(id)!).filter(Boolean);
    attempted.push(...stageJobs.map(job => job.id));
    const settled = await Promise.allSettled(stageJobs.map(job => job.run()));
    settled.forEach((result, index) => {
      if (result.status === "fulfilled") results.push(...result.value);
      else {
        const reason: any = result.reason;
        providerErrors.push({
          provider: stageJobs[index].id,
          error: clean(reason?.message || reason || "Provider request failed", 240)
        });
      }
    });
  };

  // Start with the providers best suited to the user's intent. Only fan out
  // when the first pass does not produce enough distinct, relevant material.
  await runStage(selectedPrimary);
  let ranked = rankMediaResults(results, query);
  const strongCount = ranked.filter(item => item.relevanceScore >= 0.75).length;
  if (strongCount < plan.target && selectedFallback.length) {
    await runStage(selectedFallback);
    ranked = rankMediaResults(results, query);
  }
  const unique = ranked.slice(0, 30).map(item => {
    if (item.kind !== "image" || !item.previewUrl) return item;
    const preview = new URL("/api/media-image", request.url);
    preview.searchParams.set("url", item.previewUrl);
    return { ...item, previewUrl: preview.toString() };
  });
  const failedProviders = providerErrors.map(item => item.provider);
  const providersUsed = [...new Set(unique.map((item: any) => item.provider))];

  return json({
    query, type, intent: intents[0], intents, searchQueries: expandedQueries(query), strategy: "intent-routed-adaptive",
    providerPlan: { primary: selectedPrimary, fallback: selectedFallback, attempted, used: providersUsed,
      fallbackTriggered: attempted.some(id => selectedFallback.includes(id)) },
    source: providersUsed, providers: providerStatus(env), failedProviders, providerErrors, results: unique,
    rightsNotice: "Check each item's licence, attribution and usage terms before reusing or publishing it. AURORA does not bypass restrictions."
  }, headers);
}
