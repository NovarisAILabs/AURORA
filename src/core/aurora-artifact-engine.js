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
function inferArtifactRequest(prompt) {
  const text = String(prompt || "");
  const app = /\b(create|build|make|develop|generate|design)\b.{0,100}\b(app|application|website|web app|dashboard|portal|site|landing page|tool)\b/i.test(text) || /\b(build|create) me\b.{0,50}\b(app|website|dashboard)\b/i.test(text);
  const code = /\b(write|generate|create|build|fix|debug|modify|edit|refactor)\b.{0,90}\b(code|script|component|function|program|project|repository|repo)\b/i.test(text);
  const document = /\b(write|create|draft|generate|prepare|make|format|edit|revise)\b.{0,90}\b(document|report|letter|essay|proposal|memo|cv|resume|minutes|notes|assignment|article|pdf|docx)\b/i.test(text);
  const chart = /\b(create|make|generate|build|plot|draw)\b.{0,80}\b(chart|graph|visuali[sz]ation|bar chart|line chart|pie chart)\b/i.test(text);
  const spreadsheet = /\b(create|make|generate|build)\b.{0,80}\b(spreadsheet|workbook|excel|csv|table of data)\b/i.test(text);
  const presentation = /\b(create|make|generate|build)\b.{0,80}\b(presentation|slides|powerpoint|deck)\b/i.test(text);
  if (app) return { kind:"web_app", title:"App project", mode:"preview", instruction:"Create a real project artifact, not only an explanation. Return a single <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}. Include a complete runnable index.html for a browser preview when building a web app. Keep code in separate files where practical. Do not claim hosting or deployment is available unless the connected integration confirms it. Do not include external network dependencies in preview code." };
  if (chart) return { kind:"chart", title:"Chart", mode:"preview", instruction:"Create a chart artifact using a CSV data file with a header row and at least one numeric series. Return an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}; use kind chart and include chart-data.csv. Do not invent data; use the figures supplied by the user or clearly labelled illustrative data when requested." };
  if (spreadsheet) return { kind:"spreadsheet", title:"Spreadsheet", mode:"preview", instruction:"Return a useful editable spreadsheet artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}; use CSV as the portable data source and include clear column headers." };
  if (presentation) return { kind:"presentation", title:"Presentation", mode:"preview", instruction:"Return a presentation artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}; provide slide-by-slide content in Markdown and a self-contained HTML slide preview if possible." };
  if (document) return { kind:"document", title:"Document", mode:"preview", instruction:"Return a complete, polished document artifact in an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}. Use Markdown as the editable source and preserve headings, lists and tables." };
  if (code) return { kind:"code", title:"Code", mode:"code", instruction:"Return code as an <aurora-artifact> JSON block with {kind,title,files:[{path,content}]}. Include complete files and their project-relative paths, not isolated snippets when a complete file is requested." };
  return null;
}
function parseTaggedArtifact(reply) {
  const match = String(reply || "").match(/<aurora-artifact>\s*([\s\S]*?)\s*<\/aurora-artifact>/i);
  if (!match) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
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
  if (!request && !baseArtifact) return null;
  const parsed = parseTaggedArtifact(reply);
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

export { inferArtifactRequest, buildArtifactFromReply, normaliseFiles, safeArtifactPath, artifactFileContext, isSupportedArtifactTextPath, inspectArtifactHosting, MIME_BY_EXT };
