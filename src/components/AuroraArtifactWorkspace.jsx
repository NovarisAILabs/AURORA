import { useEffect, useMemo, useRef, useState } from "react";
import { Code2, Download, Eye, FileArchive, FileCode2, FileText, History, Maximize2, Minimize2, Printer, Save, Upload, X } from "lucide-react";
import { isSupportedArtifactTextPath, normaliseFiles, safeArtifactPath } from "../core/aurora-artifact-engine.js";
import "./AuroraArtifactWorkspace.css";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const textExt = /\.(html?|css|[cm]?jsx?|tsx?|json|md|txt|py|java|kt|xml|svg|sql|csv|ya?ml|toml|sh|gradle|properties)$/i;

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function dosDateTime(date = new Date()) {
  return { time: ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | (Math.floor(date.getSeconds() / 2) & 31), date: (((date.getFullYear() - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31) };
}
function concatBytes(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}
function makeZip(entries) {
  const local = [], central = [];
  let offset = 0;
  const stamp = dosDateTime();
  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const data = encoder.encode(entry.content);
    const crc = crc32(data);
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0x0800, true);
    view.setUint16(8, 0, true); view.setUint16(10, stamp.time, true); view.setUint16(12, stamp.date, true);
    view.setUint32(14, crc, true); view.setUint32(18, data.length, true); view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true); view.setUint16(28, 0, true); header.set(name, 30);
    local.push(header, data);
    const directory = new Uint8Array(46 + name.length);
    const dv = new DataView(directory.buffer);
    dv.setUint32(0, 0x02014b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 20, true); dv.setUint16(8, 0x0800, true);
    dv.setUint16(10, 0, true); dv.setUint16(12, stamp.time, true); dv.setUint16(14, stamp.date, true);
    dv.setUint32(16, crc, true); dv.setUint32(20, data.length, true); dv.setUint32(24, data.length, true);
    dv.setUint16(28, name.length, true); dv.setUint16(30, 0, true); dv.setUint16(32, 0, true);
    dv.setUint16(34, 0, true); dv.setUint16(36, 0, true); dv.setUint32(38, 0, true); dv.setUint32(42, offset, true);
    directory.set(name, 46); central.push(directory);
    offset += header.length + data.length;
  }
  const centralBytes = concatBytes(central);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true); endView.setUint16(8, entries.length, true); endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralBytes.length, true); endView.setUint32(16, offset, true);
  return new Blob([concatBytes([...local, centralBytes, end])], { type: "application/zip" });
}
async function readZipProject(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 18 * 1024 * 1024) throw new Error("ZIP projects must be smaller than 18 MB.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let endOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) if (view.getUint32(i, true) === 0x06054b50) { endOffset = i; break; }
  if (endOffset < 0) throw new Error("This ZIP archive is incomplete or unsupported.");
  const count = view.getUint16(endOffset + 10, true);
  let cursor = view.getUint32(endOffset + 16, true);
  if (count > 180) throw new Error("This project contains too many files (maximum 180).");
  const files = [];
  let total = 0;
  for (let index = 0; index < count; index++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("The ZIP directory is invalid.");
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const path = decoder.decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!path || path.endsWith("/") || !textExt.test(path) || /(^|\/)node_modules\//i.test(path) || /(^|\/)(\.git|dist|build)\//i.test(path)) continue;
    if (uncompressedSize > 300000 || total + uncompressedSize > 1200000) throw new Error("Project text exceeds the local import limit.");
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("A ZIP file entry is invalid.");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    let contentBytes = bytes.slice(dataStart, dataStart + compressedSize);
    if (method === 8) {
      if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot unpack compressed ZIP files. Upload individual source files instead.");
      const stream = new Blob([contentBytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      contentBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } else if (method !== 0) continue;
    const content = decoder.decode(contentBytes);
    if (content.includes("\u0000")) continue;
    total += content.length;
    files.push({ path: safeArtifactPath(path), content, language: path.split(".").pop().toLowerCase() });
  }
  if (!files.length) throw new Error("No supported text or source files were found in this ZIP.");
  return normaliseFiles(files);
}
export async function readArtifactProjectFile(file) {
  if (!file) throw new Error("Choose a project file first.");
  if (file.size > 18 * 1024 * 1024) throw new Error("Project files must be smaller than 18 MB.");
  if (/\.zip$/i.test(file.name) || file.type === "application/zip") return readZipProject(file);
  if (!textExt.test(file.name)) throw new Error("Choose a ZIP project or a supported source/document file.");
  const content = await file.text();
  return normaliseFiles([{ path: safeArtifactPath(file.name), content, language: file.name.split(".").pop().toLowerCase() }]);
}
function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function markdownHtml(markdown) {
  const escaped = escapeHtml(markdown).replace(/\r/g, "");
  const lines = escaped.split("\n");
  const output = [];
  let list = false;
  for (const line of lines) {
    if (/^\s*[-*]\s+/.test(line)) {
      if (!list) { output.push("<ul>"); list = true; }
      output.push("<li>" + line.replace(/^\s*[-*]\s+/, "") + "</li>");
    } else {
      if (list) { output.push("</ul>"); list = false; }
      if (/^###\s+/.test(line)) output.push("<h3>" + line.replace(/^###\s+/, "") + "</h3>");
      else if (/^##\s+/.test(line)) output.push("<h2>" + line.replace(/^##\s+/, "") + "</h2>");
      else if (/^#\s+/.test(line)) output.push("<h1>" + line.replace(/^#\s+/, "") + "</h1>");
      else if (/^&gt;\s?/.test(line)) output.push("<blockquote>" + line.replace(/^&gt;\s?/, "") + "</blockquote>");
      else if (line.trim()) output.push("<p>" + line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>") + "</p>");
    }
  }
  if (list) output.push("</ul>");
  return output.join("\n");
}
function csvHtml(source) {
  const rows = String(source).trim().split(/\r?\n/).slice(0, 250).map(line => line.split(",").map(cell => cell.replace(/^"|"$/g, "").replace(/""/g, '"')));
  if (!rows.length) return "<p>No spreadsheet rows.</p>";
  return "<table><thead><tr>" + rows[0].map(cell => "<th>" + escapeHtml(cell) + "</th>").join("") + "</tr></thead><tbody>" + rows.slice(1).map(row => "<tr>" + rows[0].map((_, i) => "<td>" + escapeHtml(row[i] || "") + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
}
function previewHtml(artifact, files) {
  const htmlFile = files.find(file => /(^|\/)index\.html?$/i.test(file.path)) || files.find(file => /\.html?$/i.test(file.path));
  let html;
  if (htmlFile) {
    html = htmlFile.content;
    const css = files.filter(file => file.path.endsWith(".css")).map(file => "<style>" + file.content.replace(/<\/style/gi, "<\\/style") + "</style>").join("\n");
    const scripts = files.filter(file => file.path.endsWith(".js") && !/node_modules/i.test(file.path)).map(file => "<script>" + file.content.replace(/<\/script/gi, "<\\/script") + "<\/script>").join("\n");
    html = html.replace(/<script\b[^>]*\bsrc\s*=\s*["'][^"']+["'][^>]*>[\s\S]*?<\/script>/gi, "");
    html = html.replace(/<link\b[^>]*href\s*=\s*["']https?:[^"']+["'][^>]*>/gi, "");
    html = html.replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "");
    html = html.replace(/<base\b[^>]*>/gi, "");
    html = html.replace(/<\/head>/i, css + "</head>");
    html = html.replace(/<\/body>/i, scripts + "</body>");
  } else {
    const file = files.find(item => /\.csv$/i.test(item.path)) || files.find(item => /\.(md|txt)$/i.test(item.path)) || files[0];
    const body = file.path.endsWith(".csv") ? csvHtml(file.content) : markdownHtml(file.content);
    html = "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>" + escapeHtml(artifact.title) + "</title><style>body{font:16px/1.65 system-ui,sans-serif;color:#172033;max-width:900px;margin:40px auto;padding:0 24px}h1,h2,h3{line-height:1.25}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd4e0;padding:8px;text-align:left}th{background:#eef2f8}blockquote{border-left:3px solid #789;padding-left:14px;color:#566}</style></head><body>" + body + "</body></html>";
  }
  const csp = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'\">";
  return html.includes("</head>") ? html.replace("</head>", csp + "</head>") : csp + html;
}
function download(content, name, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function xmlEscape(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function createDocxBlob(title, markdown) {
  const paragraphs = String(markdown || "").split(/\\r?\\n/).map(line => {
    const trimmed = line.trim();
    if (!trimmed) return "<w:p/>";
    const heading = trimmed.match(/^(#{1,3})\\s+(.*)$/);
    const bullet = trimmed.match(/^[-*]\\s+(.*)$/);
    const numbered = trimmed.match(/^\\d+[.)]\\s+(.*)$/);
    const value = (heading?.[2] || bullet?.[1] || numbered?.[1] || trimmed.replace(/^\\|/,"").replace(/\\|$/,"").replace(/\\|/g,"  |  ")).replace(/\\*\\*(.*?)\\*\\*/g,"$1").replace(/\\*(.*?)\\*/g,"$1");
    const style = heading ? "Heading" + heading[1].length : bullet ? "ListParagraph" : "Normal";
    const text = bullet ? "•  " + value : numbered ? "•  " + value : value;
    return "<w:p><w:pPr><w:pStyle w:val=\"" + style + "\"/></w:pPr><w:r><w:t xml:space=\"preserve\">" + xmlEscape(text) + "</w:t></w:r></w:p>";
  }).join("");
  const documentXml = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:pPr><w:pStyle w:val=\"Title\"/></w:pPr><w:r><w:t>" + xmlEscape(title) + "</w:t></w:r></w:p>" + paragraphs + "<w:sectPr><w:pgSz w:w=\"12240\" w:h=\"15840\"/><w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\"/></w:sectPr></w:body></w:document>";
  const stylesXml = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:styles xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:style w:type=\"paragraph\" w:default=\"1\" w:styleId=\"Normal\"><w:name w:val=\"Normal\"/></w:style><w:style w:type=\"paragraph\" w:styleId=\"Title\"><w:name w:val=\"Title\"/><w:rPr><w:b/><w:sz w:val=\"36\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Heading1\"><w:name w:val=\"heading 1\"/><w:basedOn w:val=\"Normal\"/><w:rPr><w:b/><w:sz w:val=\"30\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Heading2\"><w:name w:val=\"heading 2\"/><w:basedOn w:val=\"Normal\"/><w:rPr><w:b/><w:sz w:val=\"26\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Heading3\"><w:name w:val=\"heading 3\"/><w:basedOn w:val=\"Normal\"/><w:rPr><w:b/><w:sz w:val=\"22\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"ListParagraph\"><w:name w:val=\"List Paragraph\"/><w:basedOn w:val=\"Normal\"/></w:style></w:styles>";
  return makeZip([
    { path:"[Content_Types].xml", content:"<?xml version=\"1.0\" encoding=\"UTF-8\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/><Override PartName=\"/word/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml\"/></Types>" },
    { path:"_rels/.rels", content:"<?xml version=\"1.0\" encoding=\"UTF-8\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>" },
    { path:"word/document.xml", content:documentXml },
    { path:"word/styles.xml", content:stylesXml },
    { path:"word/_rels/document.xml.rels", content:"<?xml version=\"1.0\" encoding=\"UTF-8\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"/>" }
  ]);
}

export default function AuroraArtifactWorkspace({ artifact, onChange, onImportProject, compact = false }) {
  const [view, setView] = useState(artifact?.viewMode || (artifact?.kind === "code" ? "code" : "preview"));
  const [selectedPath, setSelectedPath] = useState(artifact?.files?.[0]?.path || "");
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const fileRef = useRef(null);
  const editSnapshotRef = useRef(null);
  const files = useMemo(() => {
    try { return normaliseFiles(artifact?.files || []); } catch { return []; }
  }, [artifact?.files]);
  useEffect(() => {
    if (!files.some(file => file.path === selectedPath)) setSelectedPath(files[0]?.path || "");
  }, [files, selectedPath]);
  const selected = files.find(file => file.path === selectedPath) || files[0];
  const preview = useMemo(() => previewHtml(artifact || { title:"AURORA artifact" }, files), [artifact, files]);
  const updateSelected = content => {
    if (!selected || !onChange) return;
    onChange({ ...artifact, files: files.map(file => file.path === selected.path ? { ...file, content } : file) });
  };
  const saveEditRevision = () => {
    if (!editSnapshotRef.current || !onChange) return;
    const snapshot = editSnapshotRef.current;
    editSnapshotRef.current = null;
    const changed = snapshot.some((file, index) => file.content !== files[index]?.content || file.path !== files[index]?.path);
    if (changed) onChange({ ...artifact, revisions: [...(artifact.revisions || []), { id: "revision-" + Date.now().toString(36), createdAt: new Date().toISOString(), files: snapshot }].slice(-8) });
  };
  const restoreRevision = revision => {
    if (!onChange || !revision?.files?.length) return;
    onChange({ ...artifact, files: revision.files, revisions: [...(artifact.revisions || []), { id: "revision-" + Date.now().toString(36), createdAt: new Date().toISOString(), files }].slice(-8) });
    setView("code");
  };
  const exportProject = () => {
    try {
      const blob = makeZip(files);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = (artifact.title || "aurora-project").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".zip"; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setNotice(error.message || "Project export failed."); }
  };
  const exportCurrent = () => {
    if (!selected) return;
    const ext = selected.path.split(".").pop().toLowerCase();
    const type = ({ html:"text/html;charset=utf-8", md:"text/markdown;charset=utf-8", csv:"text/csv;charset=utf-8", json:"application/json;charset=utf-8", css:"text/css;charset=utf-8" })[ext] || "text/plain;charset=utf-8";
    download(selected.content, selected.path.split("/").pop(), type);
  };
  const printDocument = () => {
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) { setNotice("Allow pop-ups to open the print/PDF view."); return; }
    win.document.open(); win.document.write(preview); win.document.close(); win.focus(); win.print();
  };
  const exportWord = () => {
    const source = selected?.content || "";
    const blob = createDocxBlob(artifact.title || "AURORA document", source);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = (artifact.title || "document").replace(/[^a-z0-9]+/gi, "-") + ".docx"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importProject = async event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !onImportProject) return;
    try {
      const imported = await readArtifactProjectFile(file);
      onImportProject({ id:"artifact-import-" + Date.now().toString(36), kind:"code_project", title:file.name.replace(/\.zip$/i,""), files:imported, source:"uploaded_project", previewable:imported.some(item => /\.html?$/i.test(item.path)) });
    } catch (error) { setNotice(error.message || "Project import failed."); }
  };
  if (!files.length) return null;
  return (
    <section className={"aurora-artifact-card" + (expanded ? " aurora-artifact-expanded" : "") + (compact ? " aurora-artifact-compact" : "")} aria-label={artifact.title || "Generated artifact"}>
      <div className="aurora-artifact-head">
        <div className="aurora-artifact-title"><span className="aurora-artifact-mark"><FileCode2 size={17}/></span><span><strong>{artifact.title || "AURORA artifact"}</strong><small>{files.length} file{files.length === 1 ? "" : "s"} · {artifact.source === "uploaded_project" ? "Imported project" : "Generated in chat"}</small></span></div>
        <div className="aurora-artifact-head-actions">
          <button type="button" onClick={() => setExpanded(value => !value)} title={expanded ? "Exit expanded view" : "Expand workspace"} aria-label={expanded ? "Exit expanded view" : "Expand workspace"}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
          <button type="button" onClick={exportProject} title="Export complete project ZIP" aria-label="Export project"><FileArchive size={16}/></button>
          <button type="button" onClick={() => fileRef.current?.click()} title="Import another project" aria-label="Import project"><Upload size={16}/></button>
        </div>
      </div>
      <div className="aurora-artifact-toolbar">
        <div className="aurora-artifact-tabs">
          <button type="button" className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}><Eye size={14}/> Preview</button>
          <button type="button" className={view === "code" ? "active" : ""} onClick={() => setView("code")}><Code2 size={14}/> Code</button>
          <button type="button" className={view === "split" ? "active" : ""} onClick={() => setView("split")}><Eye size={14}/> Both</button>
          <button type="button" className={view === "files" ? "active" : ""} onClick={() => setView("files")}><FileText size={14}/> Files</button>
          <button type="button" className={view === "history" ? "active" : ""} onClick={() => setView("history")}><History size={14}/> History</button>
        </div>
        <div className="aurora-artifact-actions">
          {artifact.kind === "document" && <button type="button" onClick={exportWord}>DOCX</button>}
          {["document","presentation"].includes(artifact.kind) && <button type="button" onClick={printDocument}><Printer size={13}/> PDF</button>}
          <button type="button" onClick={exportCurrent}><Download size={13}/> Export file</button>
        </div>
      </div>
      <div className="aurora-artifact-body">
        {view === "preview" && <div className="aurora-artifact-preview"><div className="aurora-artifact-preview-label">SANDBOXED LIVE PREVIEW · NETWORK ACCESS BLOCKED</div><iframe title={(artifact.title || "Artifact") + " preview"} sandbox="allow-scripts" srcDoc={preview}/></div>}
        {(view === "code" || view === "split") && <div className={"aurora-artifact-editor" + (view === "split" ? " aurora-artifact-split-editor" : "")}>{view === "split" && <div className="aurora-artifact-split-preview"><div className="aurora-artifact-preview-label">LIVE PREVIEW</div><iframe title={(artifact.title || "Artifact") + " live preview"} sandbox="allow-scripts" srcDoc={preview}/></div>}<div className="aurora-artifact-filebar"><span>{selected?.path || "No file selected"}</span><button type="button" onClick={() => selected && download(selected.content, selected.path.split("/").pop())}><Download size={13}/> Download</button></div><textarea spellCheck="false" aria-label={"Edit " + (selected?.path || "artifact file")} value={selected?.content || ""} onFocus={() => { if (!editSnapshotRef.current) editSnapshotRef.current = files.map(file => ({ ...file })); }} onBlur={saveEditRevision} onChange={event => updateSelected(event.target.value)}/><div className="aurora-artifact-editor-foot"><span>Edits are saved to this chat artifact as you type.</span><Save size={13}/></div></div>}
        {view === "files" && <div className="aurora-artifact-files">{files.map(file => <button type="button" key={file.path} className={selectedPath === file.path ? "selected" : ""} onClick={() => { setSelectedPath(file.path); setView("code"); }}><FileCode2 size={15}/><span>{file.path}</span><small>{file.content.length.toLocaleString()} chars</small></button>)}</div>}
        {view === "history" && <div className="aurora-artifact-history">{(artifact.revisions || []).length ? [...artifact.revisions].reverse().map((revision, index) => <div className="aurora-artifact-history-row" key={revision.id || index}><div><strong>Revision {artifact.revisions.length - index}</strong><small>{new Date(revision.createdAt).toLocaleString()} · {revision.files?.length || 0} files</small></div><button type="button" onClick={() => restoreRevision(revision)}>Restore</button></div>) : <p>No saved revisions yet. AURORA records a version when you finish editing or request an AI change.</p>}</div>}
      </div>
      {notice && <div className="aurora-artifact-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")}><X size={13}/></button></div>}
      <input ref={fileRef} type="file" accept=".zip,.html,.htm,.css,.js,.jsx,.ts,.tsx,.json,.md,.txt,.py,.java,.kt,.csv,.sql,.xml,.svg,.yml,.yaml,.toml" hidden onChange={importProject}/>
      {artifact.source === "uploaded_project" && onImportProject && <button type="button" className="aurora-artifact-import-more" onClick={() => fileRef.current?.click()}><Upload size={14}/> Add or replace project files</button>}
    </section>
  );
}
