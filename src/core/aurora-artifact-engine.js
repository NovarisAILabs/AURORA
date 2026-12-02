const MAX_FILES = 180;
const MAX_FILE_CHARS = 300000;
const MAX_PROJECT_CHARS = 1200000;
const SAFE_EXTENSIONS = new Set(["html","htm","css","js","jsx","ts","tsx","json","md","txt","py","java","kt","xml","svg","sql","csv","yml","yaml","toml","sh","gradle","properties"]);
const MIME_BY_EXT = { html:"text/html", htm:"text/html", css:"text/css", js:"text/javascript", jsx:"text/javascript", ts:"text/plain", tsx:"text/plain", json:"application/json", md:"text/markdown", txt:"text/plain", csv:"text/csv", svg:"image/svg+xml" };

function cleanText(value, max = 120) {
  return String(value || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
}
function safeArtifactPath(value) {
  const path = String(value || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!path || path.length > 180 || path.split("/").some(part => !part || part === "." || part === "..") || path.startsWith("__")) {
    throw new Error("The artifact contains an unsafe file path.");
  }
  return path;
}
function extensionOf(path) { return String(path || "").split(".").pop().toLowerCase(); }
function isArtifactPreviewIntent(prompt) {
  const text = String(prompt || "").trim();
  return /\b(?:show|open|view|display|render|preview)\b.{0,90}\b(?:actual\s+)?(?:app|website|project|canvas)\b/i.test(text) ||
    /\b(?:show|open|view|display)\b.{0,55}\b(?:preview|canvas)\b/i.test(text);
}

function inferArtifactRequest(prompt) {
  const text = String(prompt || "").trim();
  if (!text) return null;
  const createVerb = "(?:create|build|make|develop|generate|design|prototype|produce|prepare|draft|turn)";
  const app = new RegExp("\\b" + createVerb + "\\b.{0,120}\\b(?:app|application|website|web\\s+app|dashboard|portal|site|landing\\s+page|platform|online\\s+store|admin\\s+panel)\\b", "i").test(text) ||
    /\b(?:build|create|make|design)\s+(?:me\s+)?(?:an?\s+)?(?:app|website|dashboard|portal|platform)\b/i.test(text);
  const code = /\b(?:write|generate|create|build|fix|debug|modify|edit|refactor|implement)\b.{0,100}\b(?:code|script|component|function|program|project|repository|repo|api|backend|frontend)\b/i.test(text);
  const document = /\b(?:write|create|draft|generate|prepare|make|format|edit|revise|turn)\b.{0,100}\b(?:document|report|letter|essay|proposal|memo|cv|resume|minutes|notes|study\s+guide|assignment|article|pdf|docx|worksheet|lesson\s+plan)\b/i.test(text) ||
    /\b(?:make|prepare|write|organise|organize)\s+(?:me\s+)?(?:some\s+)?(?:detailed\s+)?(?:study\s+)?notes\b/i.test(text);
  const chart = /\b(?:create|make|generate|build|plot|draw|visuali[sz]e|analyse|analyze)\b.{0,100}\b(?:chart|graph|visuali[sz]ation|bar\s+chart|line\s+chart|pie\s+chart|data\s+visual)\b/i.test(text);
  const spreadsheet = /\b(?:create|make|generate|build|prepare|organise|organize)\b.{0,100}\b(?:spreadsheet|workbook|excel|csv|table\s+of\s+data|budget\s+tracker|tracker)\b/i.test(text);
  const presentation = /\b(?:create|make|generate|build|prepare|design)\b.{0,100}\b(?:presentation|slides|powerpoint|deck)\b/i.test(text);
  if (app) return { kind:"web_app", title:"App project", mode:"preview", instruction:"Act as a senior product designer, UX architect and full-stack frontend engineer. Build a complete, polished first-release web application—not a wireframe, generic starter, tutorial, landing-page-only mockup or minimal demo. Return exactly one <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}. Before writing code, infer the product's real users, primary jobs, core entities, and most important workflows from the request. Then implement a coherent product with: (1) a distinctive visual system and strong hierarchy, refined typography, consistent spacing, deliberate colour, responsive layouts and polished details; (2) a real app shell with useful navigation, active states, page titles, contextual actions and mobile navigation; (3) a meaningful dashboard with relevant metrics, recent activity, useful charts or visual summaries, and helpful empty states; (4) fully developed feature pages for every feature the user named, not just clickable menu labels; (5) working forms with validation, feedback, editing, deletion, search, filtering, sorting and confirmation states wherever relevant; (6) realistic sample records that make the product feel populated, clearly labelled as demo data when no backend is connected; (7) persistence with localStorage for user-created or edited demo records where appropriate; (8) loading, empty, success and error states; (9) accessible labels, keyboard focus, readable contrast and touch-friendly controls. Use a complete runnable index.html plus separate style.css and app.js files where useful. Every visible primary control must do something meaningful; do not leave dead buttons, fake links, placeholder panels, repeated lorem ipsum, or menu items that open empty screens. Build the requested workflows end-to-end in the local preview. Use SVG/CSS charts and icons if useful, but avoid external network dependencies because preview runs in a sandbox. Do not fabricate live integrations, accounts, payments, trades, backend writes or real-world actions; label simulations clearly. Include enough finished functionality and realistic content to feel like a usable product. Check that navigation, forms, filters, responsive layout and key interactions work before returning the artifact. Never claim hosting or deployment unless a connected integration confirms it. CODE CORRECTNESS GATE: Before returning the artifact, review every generated file for syntax and runtime correctness. For JavaScript, use valid operators and complete expressions (for example ??, ||, &&, ternaries, commas and semicolons); never omit operators or truncate statements. Ensure all referenced variables and functions exist, event handlers target real elements, local CSS/JS paths match the delivered files, and all page routes render. For a multi-page app, implement every requested page and working navigation. Keep HTML, CSS and JavaScript in separate correctly named files when using the three-file structure. Return a valid complete artifact envelope with every file content fully closed; do not mix prose or markdown fences into file contents. If uncertain, simplify the implementation rather than output invalid code." };
  if (chart) return { kind:"chart", title:"Chart", mode:"preview", instruction:"Create a clear, polished chart artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}; use kind chart and include chart-data.csv. Include a useful title, labelled axes, readable values and a concise interpretation. Do not invent data; use supplied figures or clearly label illustrative data." };
  if (spreadsheet) return { kind:"spreadsheet", title:"Spreadsheet", mode:"preview", instruction:"Create a useful, well-structured editable spreadsheet artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}; use CSV as the portable data source and include clear headers, sensible sample rows only when labelled, and formulas/instructions where appropriate." };
  if (presentation) return { kind:"presentation", title:"Presentation", mode:"preview", instruction:"Create a complete, polished presentation artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}; include slide-by-slide content and a self-contained HTML slide preview with clear visual hierarchy, concise text and speaker notes where useful." };
  if (document) return { kind:"document", title:"Document", mode:"preview", instruction:"Create a complete, polished document artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}. Use Markdown as the editable source and preserve meaningful headings, lists, tables, examples and references where appropriate. Make the document itself the deliverable, not merely an explanation of how to write it." };
  if (code) return { kind:"code", title:"Code", mode:"code", instruction:"Return complete, coherent code files in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}. Include project-relative paths, imports, required configuration and error handling. Do not return disconnected snippets when a complete file or project is requested." };
  return null;
}
function parseTaggedArtifact(reply) {
  const match = String(reply || "").match(/<aurora-artifact>\s*([\s\S]*?)\s*<\/aurora-artifact>/i);
  if (!match) return null;
  const source = match[1].trim();
  try { return JSON.parse(source); } catch {}
  const readTag = (value, tag) => {
    const found = value.match(new RegExp("<" + tag + ">\\s*([\\s\\S]*?)\\s*</" + tag + ">", "i"));
    return found ? found[1].trim() : "";
  };
  const kind = readTag(source, "kind");
  const title = readTag(source, "title").trim();
  const filesBlock = readTag(source, "files");
  if (!kind || !filesBlock) return null;
  const files = [...filesBlock.matchAll(/<file>\s*([\s\S]*?)\s*<\/file>/gi)].map(item => {
    const body = item[1];
    const path = readTag(body, "path").replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1").trim();
    let content = readTag(body, "content");
    const cdata = content.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
    if (cdata) content = cdata[1];
    else content = content.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    return { path, content, language: path.split(".").pop().toLowerCase() };
  }).filter(file => file.path);
  return files.length ? { kind, title: title || "AURORA artifact", files } : null;
}
function parseFencedFiles(reply, kind) {
  const source = String(reply || "");
  const blocks = [];
  const regex = /(?:^|\n)(?:\*\*|###\s*)?(?:File:\s*|)([^\n`]{1,180}?\.(?:html?|css|[cm]?jsx?|tsx?|json|md|txt|py|java|kt|sql|csv|xml|svg|ya?ml|toml))(?:\*\*)?\s*`{0,3}\s*\n```([\w.+-]*)\s*\n([\s\S]*?)\n```/gi;
  let match;
  while ((match = regex.exec(source))) blocks.push({ path: match[1].trim().replace(/^File:\s*/i,""), language:match[2], content:match[3] });
  if (blocks.length) return blocks;
  const fenced = [...source.matchAll(/```([\w.+-]*)\s*\n([\s\S]*?)\n```/g)];
  if (!fenced.length) return [];
  return fenced.map((item,index) => {
    const lang = String(item[1] || "").toLowerCase();
    const ext = ({ html:"html",htm:"html",css:"css",javascript:"js",js:"js",jsx:"jsx",typescript:"ts",ts:"ts",tsx:"tsx",json:"json",python:"py",py:"py",java:"java",kotlin:"kt",sql:"sql",xml:"xml",svg:"svg",markdown:"md",md:"md",text:"txt",txt:"txt",csv:"csv" })[lang] || (kind === "web_app" ? "html" : kind === "document" ? "md" : "txt");
    return { path: index === 0 && kind === "web_app" ? "index.html" : (index === 0 ? "main." : "file-" + (index + 1) + ".") + ext, language:lang, content:item[2] };
  });
}
function normaliseFiles(files) {
  if (!Array.isArray(files) || !files.length || files.length > MAX_FILES) return [];
  let total = 0;
  const seen = new Set();
  return files.map(item => {
    const path = safeArtifactPath(item.path);
    const key = path.toLowerCase();
    if (seen.has(key)) throw new Error("The artifact contains duplicate file paths.");
    seen.add(key);
    const content = String(item.content ?? "");
    if (content.length > MAX_FILE_CHARS) throw new Error("A project file is too large to preview safely.");
    total += content.length;
    if (total > MAX_PROJECT_CHARS) throw new Error("The complete project is too large for the local artifact workspace.");
    return { path, content, language: cleanText(item.language || extensionOf(path), 30) };
  });
}
function buildArtifactFromReply(prompt, reply, baseArtifact = null) {
  const request = inferArtifactRequest(prompt);
  const parsed = parseTaggedArtifact(reply);
  if (!request && !baseArtifact && !parsed) return null;
  let files = [];
  let kind = parsed?.kind || request?.kind || baseArtifact?.kind || "code";
  let title = cleanText(parsed?.title || request?.title || baseArtifact?.title || "AURORA artifact", 100);
  if (Array.isArray(parsed?.files)) files = parsed.files;
  else files = parseFencedFiles(reply, kind);
  if (baseArtifact?.files?.length) {
    const merged = new Map(baseArtifact.files.map(file => [file.path, file]));
    for (const file of files) merged.set(file.path, file);
    files = [...merged.values()];
  }
  if (!files.length && baseArtifact?.files?.length) files = baseArtifact.files;
  if (!files.length && request?.kind === "document") files = [{ path:"document.md", content:String(reply || "").replace(/<aurora-artifact>[\s\S]*?<\/aurora-artifact>/i,"").trim(), language:"markdown" }];
  if (!files.length) return null;
  const safeFiles = normaliseFiles(files);
  const htmlFile = safeFiles.find(file => /(^|\/)index\.html?$/i.test(file.path)) || safeFiles.find(file => extensionOf(file.path) === "html");
  const createdAt = new Date().toISOString();
  const revisions = baseArtifact
    ? [...(Array.isArray(baseArtifact.revisions) ? baseArtifact.revisions : []), { id: "revision-" + Date.now().toString(36), createdAt, files: baseArtifact.files }].slice(-8)
    : [];
  return {
    id: "artifact-" + Date.now().toString(36),
    kind,
    title,
    files: safeFiles,
    revisions,
    previewable: Boolean(htmlFile || ["document","presentation","spreadsheet","chart"].includes(kind)),
    createdAt,
    source: baseArtifact ? baseArtifact.source || "uploaded_project" : "generated"
  };
}
function artifactFileContext(files, maxChars = 56000) {
  const normalised = normaliseFiles(files);
  const index = normalised.map(file => file.path).join("\n");
  const manifest = "PROJECT FILE INDEX (" + normalised.length + " supported text files):\n" + index + "\n\n";
  let remaining = Math.max(0, maxChars - manifest.length);
  const priority = path => {
    const value = path.toLowerCase();
    if (/^(readme\.md|package\.json|index\.html|vite\.config\.[^/]+|tsconfig\.json|pyproject\.toml|requirements\.txt|cargo\.toml|pom\.xml|build\.gradle)$/.test(value)) return 0;
    if (/(^|\/)(src\/)?(main|app|index|server|routes|router)\.[cm]?[jt]sx?$/.test(value)) return 1;
    if (/\.(md|json|ya?ml|toml)$/.test(value)) return 2;
    return 3;
  };
  const ordered = [...normalised].sort((a,b) => priority(a.path) - priority(b.path));
  const chunks = [manifest];
  for (const file of ordered) {
    if (remaining <= 0) break;
    const content = file.content.slice(0, remaining);
    const clipped = content.length < file.content.length ? "\n[File content truncated for this request]" : "";
    chunks.push("FILE: " + file.path + "\n\x60\x60\x60" + (file.language || "") + "\n" + content + clipped + "\n\x60\x60\x60");
    remaining -= content.length + clipped.length;
  }
  return chunks.join("\n\n");
}

function inspectArtifactHosting(runtime) {
  let integrations = [];
  try { integrations = runtime?.integrationCatalog?.() || []; } catch {}
  const records = Array.isArray(integrations) ? integrations : [];
  const cloudflare = records.find(item => item.id === "cloudflare");
  const github = records.find(item => item.id === "github");
  const connected = records.filter(item => item.status === "connected").map(item => ({ id:item.id, name:item.name, status:item.status }));
  return {
    cloudflare: cloudflare ? { status:cloudflare.status, canConnect:cloudflare.canConnect === true, setupNote:cloudflare.setupNote || "" } : { status:"not_registered", canConnect:false, setupNote:"No Cloudflare integration adapter is registered." },
    github: github ? { status:github.status, canConnect:github.canConnect === true, setupNote:github.setupNote || "" } : { status:"not_registered", canConnect:false, setupNote:"No GitHub integration adapter is registered." },
    connectedIntegrations: connected,
    canPublish: Boolean(cloudflare?.status === "connected" && cloudflare?.deploymentReady === true)
  };
}

function isSupportedArtifactTextPath(path) { return SAFE_EXTENSIONS.has(extensionOf(path)); }

export { inferArtifactRequest, isArtifactPreviewIntent, buildArtifactFromReply, normaliseFiles, safeArtifactPath, artifactFileContext, isSupportedArtifactTextPath, inspectArtifactHosting, MIME_BY_EXT };
