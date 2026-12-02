import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
function projectPreviewStatus(files) {
  const htmlFile = files.find(file => /(^|\/)index\.html?$/i.test(file.path)) || files.find(file => /\.html?$/i.test(file.path));
  const packageFile = files.find(file => /(^|\/)package\.json$/i.test(file.path));
  let manifest = {};
  try { manifest = packageFile ? JSON.parse(packageFile.content) : {}; } catch {}
  const dependencies = { ...(manifest.dependencies || {}), ...(manifest.devDependencies || {}) };
  const framework = Object.keys(dependencies).find(name => /^(react|react-dom|vue|@angular\/core|svelte|next|nuxt|vite|astro)$/i.test(name));
  const moduleEntry = htmlFile && /<script\b[^>]*type\s*=\s*["']module["']/i.test(htmlFile.content);
  if (framework || moduleEntry) return { ready:false, reason:"This project uses " + (framework || "JavaScript modules") + ". Its source files are imported safely, but this Canvas needs a built static version with an index.html and bundled assets to run it. The original upload is preserved." };
  if (!htmlFile) return { ready:false, reason:"The project files are imported. A live browser preview needs an index.html entry point; this upload currently contains source files only. You can still inspect and edit the code here." };
  return { ready:true, reason:"Preview generated from the uploaded HTML, CSS and JavaScript files." };
}
function previewHtml(artifact, files, previewToken = "") {
  const status = projectPreviewStatus(files);
  if (!status.ready && artifact?.source === "uploaded_project") {
    return "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><style>body{margin:0;background:#0b1220;color:#e8f1ff;font:15px/1.6 system-ui,sans-serif;display:grid;min-height:100vh;place-items:center;padding:24px;box-sizing:border-box}.panel{max-width:560px;padding:28px;border:1px solid #31445f;border-radius:18px;background:#111e31}h2{margin:0 0 12px;font-size:20px}p{color:#b6c7dc;margin:0}</style></head><body><main class='panel'><h2>Project imported successfully</h2><p>" + escapeHtml(status.reason) + "</p></main></body></html>";
  }
  const htmlFile = files.find(file => /(^|\/)index\.html?$/i.test(file.path)) || files.find(file => /\.html?$/i.test(file.path));
  let html;
  if (htmlFile) {
    html = htmlFile.content;
    const css = files.filter(file => file.path.endsWith(".css")).map(file => "<style>" + file.content.replace(/<\/style/gi, "<\/style") + "</style>").join("\n");
    const scripts = files.filter(file => file.path.endsWith(".js") && !/node_modules/i.test(file.path)).map(file => "<script>" + file.content.replace(/<\/script/gi, "<\/script") + "<\/script>").join("\n");
    const storageShim = "<script>(function(){function makeStorage(){var values=Object.create(null);return {getItem:function(key){return Object.prototype.hasOwnProperty.call(values,key)?values[key]:null},setItem:function(key,value){values[String(key)]=String(value)},removeItem:function(key){delete values[String(key)]},clear:function(){values=Object.create(null)},key:function(index){return Object.keys(values)[index]||null},get length(){return Object.keys(values).length}}}try{Object.defineProperty(window,'localStorage',{configurable:true,value:makeStorage()});Object.defineProperty(window,'sessionStorage',{configurable:true,value:makeStorage()})}catch(error){window.__AURORA_PREVIEW_STORAGE_UNAVAILABLE__=true}})();</script>";
    const diagnostics = "<style>#aurora-preview-runtime-error{display:none;position:fixed;z-index:2147483647;left:12px;right:12px;bottom:12px;max-height:38vh;overflow:auto;padding:14px;border:1px solid #fda4af;border-radius:12px;background:#fff1f2;color:#881337;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap}</style><script>(function(){var token=" + JSON.stringify(previewToken) + ";var appExpected=" + JSON.stringify(artifact?.kind === "web_app") + ";var hadError=false;function notify(type,payload){try{parent.postMessage(Object.assign({source:'AURORA_PREVIEW_RUNTIME',token:token,type:type},payload||{}),'*')}catch(e){}}function report(message){hadError=true;var value=String(message||'Unknown error').slice(0,1200);var box=document.getElementById('aurora-preview-runtime-error');if(!box){box=document.createElement('pre');box.id='aurora-preview-runtime-error';document.body.appendChild(box)}box.style.display='block';box.textContent='Preview encountered a code error\\n'+value;notify('ERROR',{message:value})}window.addEventListener('error',function(event){report((event.message||'Script error')+(event.filename?'\\n'+event.filename+':'+event.lineno:''))});window.addEventListener('unhandledrejection',function(event){report('Unhandled promise rejection: '+(event.reason&&event.reason.message||event.reason||'Unknown error'))});function ready(){var body=document.body;var text=(body&&body.innerText||'').trim();var elements=body?Array.prototype.filter.call(body.children,function(node){return !['SCRIPT','STYLE'].includes(node.tagName)}).length:0;var interactive=body&&body.querySelector('nav,form,button,a[href],input,select,textarea,table,[role=button],[role=navigation]');notify('READY',{empty:!text&&!elements,weakApp:!!appExpected&&!interactive&&text.length<40,healthy:!hadError&&!!text&&(!appExpected||!!interactive||text.length>=40)})}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(ready,700)});else setTimeout(ready,700)})();</script>";
    html = html.replace(/<script\b[^>]*\bsrc\s*=\s*["'][^"']+["'][^>]*>[\s\S]*?<\/script>/gi, "");
    html = html.replace(/<link\b[^>]*href\s*=\s*["']https?:[^"']+["'][^>]*>/gi, "");
    html = html.replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "");
    html = html.replace(/<base\b[^>]*>/gi, "");
    html = html.replace(/<\/head>/i, storageShim + css + "</head>");
    html = html.replace(/<\/body>/i, diagnostics + scripts + "</body>");
  } else {
    const file = files.find(item => /\.csv$/i.test(item.path)) || files.find(item => /\.(md|txt)$/i.test(item.path)) || files[0];
    const body = file.path.endsWith(".csv") ? (artifact.kind === "chart" ? chartSvg(file.content, artifact.title) : csvHtml(file.content)) : markdownHtml(file.content);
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
  const paragraphs = String(markdown || "").split(/\r?\n/).map(line => {
    const trimmed = line.trim();
    if (!trimmed) return "<w:p/>";
    const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
    const bullet = trimmed.match(/^[-*]\s+(.*)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
    const value = (heading?.[2] || bullet?.[1] || numbered?.[1] || trimmed.replace(/^\|/,"").replace(/\|$/,"").replace(/\|/g,"  |  ")).replace(/\*\*(.*?)\*\*/g,"$1").replace(/\*(.*?)\*/g,"$1");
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


function parseCsvRows(source) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const input = String(source || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}
function chartSvg(source, title = "Chart") {
  const rows = parseCsvRows(source);
  const points = rows.slice(1).map(row => ({ label: String(row[0] || "").slice(0, 24), value: Number(String(row[1] || "").replace(/,/g, "")) })).filter(item => Number.isFinite(item.value));
  if (!points.length) return "<p>To preview a chart, add a CSV file with a label column and a numeric value column.</p>";
  const width = 900, height = 440, left = 76, right = 28, top = 62, bottom = 82;
  const max = Math.max(1, ...points.map(item => item.value));
  const min = Math.min(0, ...points.map(item => item.value));
  const range = Math.max(1, max - min);
  const plotHeight = height - top - bottom;
  const slot = (width - left - right) / points.length;
  const barWidth = Math.max(8, Math.min(56, slot * .62));
  const bars = points.map((item, index) => {
    const barHeight = Math.max(2, ((item.value - min) / range) * plotHeight);
    const x = left + index * slot + (slot - barWidth) / 2;
    const y = top + plotHeight - barHeight;
    return "<rect x='" + x.toFixed(1) + "' y='" + y.toFixed(1) + "' width='" + barWidth.toFixed(1) + "' height='" + barHeight.toFixed(1) + "' rx='7' fill='#60a5fa'/><text x='" + (x + barWidth / 2).toFixed(1) + "' y='" + (y - 9).toFixed(1) + "' text-anchor='middle' font-size='12' fill='#dbeafe'>" + item.value + "</text><text x='" + (left + index * slot + slot / 2).toFixed(1) + "' y='" + (height - 38) + "' text-anchor='middle' font-size='11' fill='#64748b'>" + escapeHtml(item.label) + "</text>";
  }).join("");
  const grid = Array.from({length:5}, (_, i) => {
    const y = top + (plotHeight * i / 4);
    const value = max - (range * i / 4);
    return "<line x1='" + left + "' y1='" + y.toFixed(1) + "' x2='" + (width-right) + "' y2='" + y.toFixed(1) + "' stroke='#dbe4ef' stroke-dasharray='4 5'/><text x='" + (left-12) + "' y='" + (y+4).toFixed(1) + "' text-anchor='end' font-size='11' fill='#64748b'>" + value.toFixed(1) + "</text>";
  }).join("");
  return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 " + width + " " + height + "' role='img' aria-label='" + escapeHtml(title) + "'><rect width='100%' height='100%' rx='16' fill='#fff'/><text x='" + left + "' y='34' font-size='20' font-weight='700' fill='#172033'>" + escapeHtml(title) + "</text>" + grid + bars + "</svg>";
}
function xlsxColumn(index) {
  let value = index + 1, name = "";
  while (value) { const remainder = (value - 1) % 26; name = String.fromCharCode(65 + remainder) + name; value = Math.floor((value - 1) / 26); }
  return name;
}
function createXlsxBlob(title, csv) {
  const rows = parseCsvRows(csv);
  if (!rows.length) throw new Error("Add some CSV rows before exporting a spreadsheet.");
  const sheetRows = rows.slice(0, 5000).map((row, rowIndex) => "<row r='" + (rowIndex + 1) + "'>" + row.slice(0, 80).map((value, colIndex) => {
    const ref = xlsxColumn(colIndex) + (rowIndex + 1);
    const numeric = rowIndex > 0 && String(value).trim() !== "" && Number.isFinite(Number(String(value).replace(/,/g, "")));
    return numeric ? "<c r='" + ref + "'><v>" + Number(String(value).replace(/,/g, "")) + "</v></c>" : "<c r='" + ref + "' t='inlineStr'><is><t xml:space='preserve'>" + xmlEscape(value) + "</t></is></c>";
  }).join("") + "</row>").join("");
  const safeTitle = xmlEscape(String(title || "AURORA Spreadsheet").slice(0, 31));
  return makeZip([
    {path:"[Content_Types].xml",content:"<?xml version='1.0' encoding='UTF-8'?><Types xmlns='http://schemas.openxmlformats.org/package/2006/content-types'><Default Extension='rels' ContentType='application/vnd.openxmlformats-package.relationships+xml'/><Default Extension='xml' ContentType='application/xml'/><Override PartName='/xl/workbook.xml' ContentType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'/><Override PartName='/xl/worksheets/sheet1.xml' ContentType='application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml'/><Override PartName='/xl/styles.xml' ContentType='application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml'/></Types>"},
    {path:"_rels/.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument' Target='xl/workbook.xml'/></Relationships>"},
    {path:"xl/workbook.xml",content:"<?xml version='1.0' encoding='UTF-8'?><workbook xmlns='http://schemas.openxmlformats.org/spreadsheetml/2006/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'><sheets><sheet name='" + safeTitle + "' sheetId='1' r:id='rId1'/></sheets></workbook>"},
    {path:"xl/_rels/workbook.xml.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet' Target='worksheets/sheet1.xml'/><Relationship Id='rId2' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles' Target='styles.xml'/></Relationships>"},
    {path:"xl/worksheets/sheet1.xml",content:"<?xml version='1.0' encoding='UTF-8'?><worksheet xmlns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'><sheetData>" + sheetRows + "</sheetData><autoFilter ref='A1:" + xlsxColumn(Math.max(0,(rows[0]||[]).length-1)) + Math.max(1,Math.min(5000,rows.length)) + "'/></worksheet>"},
    {path:"xl/styles.xml",content:"<?xml version='1.0' encoding='UTF-8'?><styleSheet xmlns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'><fonts count='1'><font><sz val='11'/><name val='Aptos'/></font></fonts><fills count='2'><fill><patternFill patternType='none'/></fill><fill><patternFill patternType='gray125'/></fill></fills><borders count='1'><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count='1'><xf numFmtId='0' fontId='0' fillId='0' borderId='0'/></cellStyleXfs><cellXfs count='1'><xf numFmtId='0' fontId='0' fillId='0' borderId='0' xfId='0'/></cellXfs><cellStyles count='1'><cellStyle name='Normal' xfId='0' builtinId='0'/></cellStyles></styleSheet>"}
  ]);
}
function createPptxBlob(title, markdown) {
  const source = String(markdown || "");
  const blocks = source.split(/^\s*---+\s*$/m).map(block => block.trim()).filter(Boolean);
  const slideBlocks = (blocks.length ? blocks : [source]).slice(0, 24);
  const slides = slideBlocks.map((block, index) => {
    const lines = block.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const headingIndex = lines.findIndex(line => /^#{1,2}\s+/.test(line));
    const heading = (headingIndex >= 0 ? lines.splice(headingIndex, 1)[0].replace(/^#{1,2}\s+/, "") : (index === 0 ? title : "Slide " + (index + 1))).slice(0, 120);
    const body = lines.map(line => line.replace(/^#{1,6}\s+/, "").replace(/^[-*]\s+/, "• ").replace(/^\d+[.)]\s+/, "• ").replace(/\*\*(.*?)\*\*/g, "$1")).slice(0, 10);
    const paragraph = (value, size, bold = false) => "<a:p><a:pPr marL='0' indent='0'/><a:r><a:rPr lang='en-US' sz='" + size + "' b='" + (bold ? "1" : "0") + "' dirty='0'><a:solidFill><a:srgbClr val='172033'/></a:solidFill></a:rPr><a:t>" + xmlEscape(value) + "</a:t></a:r><a:endParaRPr lang='en-US' sz='" + size + "'/></a:p>";
    const shape = (id, name, x, y, cx, cy, textBody) => "<p:sp><p:nvSpPr><p:cNvPr id='" + id + "' name='" + name + "'/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x='" + x + "' y='" + y + "'/><a:ext cx='" + cx + "' cy='" + cy + "'/></a:xfrm><a:prstGeom prst='rect'><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap='square' lIns='0' rIns='0' tIns='0' bIns='0'/><a:lstStyle/>" + textBody + "</p:txBody></p:sp>";
    const tree = "<p:nvGrpSpPr><p:cNvPr id='1' name=''/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x='0' y='0'/><a:ext cx='0' cy='0'/><a:chOff x='0' y='0'/><a:chExt cx='0' cy='0'/></a:xfrm></p:grpSpPr>";
    const titleShape = shape(2,"Title",700000,500000,10800000,1100000,paragraph(heading,3400,true));
    const bodyShape = shape(3,"Content",850000,1900000,10500000,4400000,body.map(line => paragraph(line,2100,false)).join("") || paragraph(" ",2100));
    return {path:"ppt/slides/slide" + (index+1) + ".xml",content:"<?xml version='1.0' encoding='UTF-8' standalone='yes'?><p:sld xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xmlns:p='http://schemas.openxmlformats.org/presentationml/2006/main'><p:cSld><p:spTree>" + tree + titleShape + bodyShape + "</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>"};
  });
  const slideIds = slides.map((_, index) => "<p:sldId id='" + (256+index) + "' r:id='rId" + (index+2) + "'/>").join("");
  const slideRels = slides.map((_, index) => "<Relationship Id='rId" + (index+2) + "' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide' Target='slides/slide" + (index+1) + ".xml'/>").join("");
  const overrides = slides.map((_, index) => "<Override PartName='/ppt/slides/slide" + (index+1) + ".xml' ContentType='application/vnd.openxmlformats-officedocument.presentationml.slide+xml'/>").join("");
  const theme = "<?xml version='1.0' encoding='UTF-8' standalone='yes'?><a:theme xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main' name='AURORA'><a:themeElements><a:clrScheme name='AURORA'><a:dk1><a:srgbClr val='172033'/></a:dk1><a:lt1><a:srgbClr val='FFFFFF'/></a:lt1><a:dk2><a:srgbClr val='334155'/></a:dk2><a:lt2><a:srgbClr val='F8FAFC'/></a:lt2><a:accent1><a:srgbClr val='3B82F6'/></a:accent1><a:accent2><a:srgbClr val='06B6D4'/></a:accent2><a:accent3><a:srgbClr val='8B5CF6'/></a:accent3><a:accent4><a:srgbClr val='10B981'/></a:accent4><a:accent5><a:srgbClr val='F59E0B'/></a:accent5><a:accent6><a:srgbClr val='EF4444'/></a:accent6><a:hlink><a:srgbClr val='2563EB'/></a:hlink><a:folHlink><a:srgbClr val='7C3AED'/></a:folHlink></a:clrScheme><a:fontScheme name='AURORA'><a:majorFont><a:latin typeface='Aptos Display'/></a:majorFont><a:minorFont><a:latin typeface='Aptos'/></a:minorFont></a:fontScheme><a:fmtScheme name='AURORA'><a:fillStyleLst><a:solidFill><a:schemeClr val='phClr'/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w='9525'><a:solidFill><a:schemeClr val='phClr'/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val='lt1'/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>";
  const master = "<?xml version='1.0' encoding='UTF-8' standalone='yes'?><p:sldMaster xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xmlns:p='http://schemas.openxmlformats.org/presentationml/2006/main'><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id='1' name=''/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x='0' y='0'/><a:ext cx='0' cy='0'/><a:chOff x='0' y='0'/><a:chExt cx='0' cy='0'/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1='lt1' tx1='dk1' bg2='lt2' tx2='dk2' accent1='accent1' accent2='accent2' accent3='accent3' accent4='accent4' accent5='accent5' accent6='accent6' hlink='hlink' folHlink='folHlink'/><p:sldLayoutIdLst><p:sldLayoutId id='1' r:id='rId1'/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>";
  const layout = "<?xml version='1.0' encoding='UTF-8' standalone='yes'?><p:sldLayout xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xmlns:p='http://schemas.openxmlformats.org/presentationml/2006/main' type='blank' preserve='1'><p:cSld name='Blank'><p:spTree><p:nvGrpSpPr><p:cNvPr id='1' name=''/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x='0' y='0'/><a:ext cx='0' cy='0'/><a:chOff x='0' y='0'/><a:chExt cx='0' cy='0'/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";
  const types = "<?xml version='1.0' encoding='UTF-8'?><Types xmlns='http://schemas.openxmlformats.org/package/2006/content-types'><Default Extension='rels' ContentType='application/vnd.openxmlformats-package.relationships+xml'/><Default Extension='xml' ContentType='application/xml'/><Override PartName='/ppt/presentation.xml' ContentType='application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'/><Override PartName='/ppt/slideMasters/slideMaster1.xml' ContentType='application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml'/><Override PartName='/ppt/slideLayouts/slideLayout1.xml' ContentType='application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml'/><Override PartName='/ppt/theme/theme1.xml' ContentType='application/vnd.openxmlformats-officedocument.theme+xml'/>" + overrides + "</Types>";
  return makeZip([
    {path:"[Content_Types].xml",content:types},
    {path:"_rels/.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument' Target='ppt/presentation.xml'/></Relationships>"},
    {path:"ppt/presentation.xml",content:"<?xml version='1.0' encoding='UTF-8' standalone='yes'?><p:presentation xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xmlns:p='http://schemas.openxmlformats.org/presentationml/2006/main'><p:sldMasterIdLst><p:sldMasterId id='2147483648' r:id='rId1'/></p:sldMasterIdLst><p:sldIdLst>" + slideIds + "</p:sldIdLst><p:sldSz cx='12192000' cy='6858000' type='wide'/><p:notesSz cx='6858000' cy='9144000'/><p:defaultTextStyle/></p:presentation>"},
    {path:"ppt/_rels/presentation.xml.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster' Target='slideMasters/slideMaster1.xml'/>" + slideRels + "</Relationships>"},
    {path:"ppt/slideMasters/slideMaster1.xml",content:master},
    {path:"ppt/slideMasters/_rels/slideMaster1.xml.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout' Target='../slideLayouts/slideLayout1.xml'/><Relationship Id='rId2' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme' Target='../theme/theme1.xml'/></Relationships>"},
    {path:"ppt/slideLayouts/slideLayout1.xml",content:layout},
    {path:"ppt/slideLayouts/_rels/slideLayout1.xml.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster' Target='../slideMasters/slideMaster1.xml'/></Relationships>"},
    {path:"ppt/theme/theme1.xml",content:theme},
    ...slides,
    ...slides.map((_,index)=>({path:"ppt/slides/_rels/slide" + (index+1) + ".xml.rels",content:"<?xml version='1.0' encoding='UTF-8'?><Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout' Target='../slideLayouts/slideLayout1.xml'/></Relationships>"}))
  ]);
}

export default function AuroraArtifactWorkspace({ artifact, onChange, onImportProject, onRepair, compact = false }) {
  const [view, setView] = useState(artifact?.viewMode || (artifact?.kind === "code" ? "code" : "preview"));
  const [selectedPath, setSelectedPath] = useState(artifact?.files?.[0]?.path || "");
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const [previewError, setPreviewError] = useState(null);
  const [repairingPreview, setRepairingPreview] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const previewTokenRef = useRef("aurora-preview-" + Math.random().toString(36).slice(2));
  const repairAttemptsRef = useRef(0);
  const lastRepairKeyRef = useRef("");
  const fileRef = useRef(null);
  const editSnapshotRef = useRef(null);
  const files = useMemo(() => {
    try { return normaliseFiles(artifact?.files || []); } catch { return []; }
  }, [artifact?.files]);
  useEffect(() => {
    if (!files.some(file => file.path === selectedPath)) setSelectedPath(files[0]?.path || "");
  }, [files, selectedPath]);
  useEffect(() => {
    if (!expanded) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = event => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [expanded]);
  useEffect(() => {
    const handlePreviewMessage = event => {
      const data = event?.data;
      if (!data || data.source !== "AURORA_PREVIEW_RUNTIME" || data.token !== previewTokenRef.current) return;
      if (data.type === "READY") {
        if (data.empty) {
          setPreviewError(current => current || { message: "The preview loaded but rendered an empty page. AURORA detected that the app UI did not mount.", kind: "blank-render" });
        } else if (data.weakApp) {
          setPreviewError(current => current || { message: "This project was requested as a working app, but the preview contains only text and no app navigation or interactive controls. AURORA is checking the generated interface.", kind: "incomplete-app" });
        } else if (data.healthy) {
          setPreviewError(null);
          setRepairingPreview(false);
          repairAttemptsRef.current = 0;
          lastRepairKeyRef.current = "";
        }
      } else if (data.type === "ERROR") {
        setPreviewError({ message: String(data.message || "Unknown preview runtime error").slice(0, 1600), kind: "runtime" });
      }
    };
    window.addEventListener("message", handlePreviewMessage);
    return () => window.removeEventListener("message", handlePreviewMessage);
  }, []);
  useEffect(() => {
    if (!previewError || !onRepair || repairingPreview) return;
    const key = (artifact?.id || artifact?.title || "artifact") + ":" + previewError.kind + ":" + previewError.message.slice(0, 220);
    if (lastRepairKeyRef.current === key || repairAttemptsRef.current >= 2) return;
    lastRepairKeyRef.current = key;
    repairAttemptsRef.current += 1;
    setRepairingPreview(true);
    Promise.resolve(onRepair({ artifact, error: previewError, attempt: repairAttemptsRef.current }))
      .catch(error => setPreviewError(current => ({ ...current, message: current.message + "\\nRepair request failed: " + String(error?.message || error).slice(0, 500) })))
      .finally(() => setRepairingPreview(false));
  }, [previewError, artifact, onRepair, repairingPreview]);
  const selected = files.find(file => file.path === selectedPath) || files[0];
  const preview = useMemo(() => previewHtml(artifact || { title:"AURORA artifact" }, files, previewTokenRef.current), [artifact, files]);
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
  const exportSpreadsheet = () => {
    try { const source = files.find(file => file.path.endsWith(".csv"))?.content || selected?.content || ""; const blob = createXlsxBlob(artifact.title || "AURORA Spreadsheet", source); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = (artifact.title || "spreadsheet").replace(/[^a-z0-9]+/gi, "-") + ".xlsx"; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (error) { setNotice(error.message || "Spreadsheet export failed."); }
  };
  const exportPresentation = () => {
    try { const source = files.find(file => /\.(md|txt)$/i.test(file.path))?.content || selected?.content || ""; const blob = createPptxBlob(artifact.title || "AURORA Presentation", source); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = (artifact.title || "presentation").replace(/[^a-z0-9]+/gi, "-") + ".pptx"; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (error) { setNotice(error.message || "Presentation export failed."); }
  };
  const exportChart = () => {
    try { const source = files.find(file => file.path.endsWith(".csv"))?.content || selected?.content || ""; download(chartSvg(source, artifact.title || "Chart"), (artifact.title || "chart").replace(/[^a-z0-9]+/gi, "-") + ".svg", "image/svg+xml;charset=utf-8"); } catch (error) { setNotice(error.message || "Chart export failed."); }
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
  const canvas = (
    <section className={"aurora-artifact-card" + (expanded ? " aurora-artifact-expanded" : "") + (compact ? " aurora-artifact-compact" : "")} aria-label={artifact.title || "Generated artifact"}>
      <div className="aurora-artifact-head">
        <div className="aurora-artifact-title"><span className="aurora-artifact-mark"><FileCode2 size={17}/></span><span><strong>{artifact.title || "AURORA artifact"}</strong><small>{files.length} file{files.length === 1 ? "" : "s"} · {artifact.source === "uploaded_project" ? "Imported project" : "Generated in chat"}</small></span></div>
        <div className="aurora-artifact-head-actions">
          <button type="button" className="aurora-artifact-canvas-toggle" onClick={() => setExpanded(value => !value)} title={expanded ? "Collapse Canvas in chat" : "Expand Canvas in chat"} aria-label={expanded ? "Collapse Canvas in chat" : "Expand Canvas in chat"}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}<span>{expanded ? "Collapse" : "Expand Canvas"}</span></button>
          <button type="button" onClick={exportProject} title="Export complete project ZIP" aria-label="Export project"><FileArchive size={16}/></button>
          <button type="button" onClick={() => fileRef.current?.click()} title="Import another project" aria-label="Import project"><Upload size={16}/></button>
        </div>
      </div>
      <div className="aurora-artifact-toolbar"><span className="aurora-artifact-toolbar-context">CANVAS</span>
        <div className="aurora-artifact-tabs">
          <button type="button" className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}><Eye size={14}/> Preview</button>
          <button type="button" className={view === "code" ? "active" : ""} onClick={() => setView("code")}><Code2 size={14}/> Code</button>
          <button type="button" className={view === "split" ? "active" : ""} onClick={() => setView("split")}><Eye size={14}/> Both</button>
          <button type="button" className={view === "files" ? "active" : ""} onClick={() => setView("files")}><FileText size={14}/> Files</button>
          <button type="button" className={view === "history" ? "active" : ""} onClick={() => setView("history")}><History size={14}/> History</button>
        </div>
        <div className="aurora-artifact-actions">
          {artifact.kind === "document" && <button type="button" onClick={exportWord}>DOCX</button>}
          {artifact.kind === "spreadsheet" && <button type="button" onClick={exportSpreadsheet}>XLSX</button>}
          {artifact.kind === "presentation" && <button type="button" onClick={exportPresentation}>PPTX</button>}
          {artifact.kind === "chart" && <button type="button" onClick={exportChart}>SVG</button>}
          {["document","presentation"].includes(artifact.kind) && <button type="button" onClick={printDocument}><Printer size={13}/> PDF</button>}
          <button type="button" onClick={exportCurrent}><Download size={13}/> Export file</button>
        </div>
      </div>
      <div className="aurora-artifact-body">
        {previewError && <div className="aurora-preview-repair-card" role="alert"><div><strong>{repairingPreview ? "AURORA is repairing the preview" : "AURORA detected a preview problem"}</strong><p>{previewError.message}</p><small>{repairingPreview ? "Inspecting the project source and preparing a corrected version…" : "The project files are preserved. You can retry or ask AURORA to repair the code."}</small></div><div className="aurora-preview-repair-actions"><button type="button" onClick={() => setPreviewRevision(value => value + 1)}>Reload preview</button><button type="button" disabled={!onRepair || repairingPreview} onClick={() => { repairAttemptsRef.current = 0; lastRepairKeyRef.current = ""; setRepairingPreview(true); onRepair?.({ artifact, error: previewError, attempt: 1 }); }}>{repairingPreview ? "Repairing…" : "Repair with AURORA"}</button></div></div>}
        {view === "preview" && <div className="aurora-artifact-preview"><div className="aurora-artifact-preview-label"><span>LIVE CANVAS PREVIEW</span><span>{artifact.source === "uploaded_project" ? (projectPreviewStatus(files).ready ? "Imported project · Sandboxed" : "Source inspection · Build required") : "Sandboxed · Network blocked"}</span></div><iframe key={previewRevision} title={(artifact.title || "Artifact") + " preview"} sandbox="allow-scripts" srcDoc={preview}/></div>}
        {(view === "code" || view === "split") && <div className={"aurora-artifact-editor" + (view === "split" ? " aurora-artifact-split-editor" : "")}>{view === "split" && <div className="aurora-artifact-split-preview"><div className="aurora-artifact-preview-label"><span>LIVE CANVAS PREVIEW</span><span>Sandboxed</span></div><iframe title={(artifact.title || "Artifact") + " live preview"} sandbox="allow-scripts" srcDoc={preview}/></div>}<div className="aurora-artifact-filebar"><span>{selected?.path || "No file selected"}</span><button type="button" onClick={() => selected && download(selected.content, selected.path.split("/").pop())}><Download size={13}/> Download</button></div><textarea spellCheck="false" aria-label={"Edit " + (selected?.path || "artifact file")} value={selected?.content || ""} onFocus={() => { if (!editSnapshotRef.current) editSnapshotRef.current = files.map(file => ({ ...file })); }} onBlur={saveEditRevision} onChange={event => updateSelected(event.target.value)}/><div className="aurora-artifact-editor-foot"><span>Edits are saved to this chat artifact as you type.</span><Save size={13}/></div></div>}
        {view === "files" && <div className="aurora-artifact-files">{files.map(file => <button type="button" key={file.path} className={selectedPath === file.path ? "selected" : ""} onClick={() => { setSelectedPath(file.path); setView("code"); }}><FileCode2 size={15}/><span>{file.path}</span><small>{file.content.length.toLocaleString()} chars</small></button>)}</div>}
        {view === "history" && <div className="aurora-artifact-history">{(artifact.revisions || []).length ? [...artifact.revisions].reverse().map((revision, index) => <div className="aurora-artifact-history-row" key={revision.id || index}><div><strong>Revision {artifact.revisions.length - index}</strong><small>{new Date(revision.createdAt).toLocaleString()} · {revision.files?.length || 0} files</small></div><button type="button" onClick={() => restoreRevision(revision)}>Restore</button></div>) : <p>No saved revisions yet. AURORA records a version when you finish editing or request an AI change.</p>}</div>}
      </div>
      {notice && <div className="aurora-artifact-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")}><X size={13}/></button></div>}
      <input ref={fileRef} type="file" accept=".zip,.html,.htm,.css,.js,.jsx,.ts,.tsx,.json,.md,.txt,.py,.java,.kt,.csv,.sql,.xml,.svg,.yml,.yaml,.toml" hidden onChange={importProject}/>
      {artifact.source === "uploaded_project" && onImportProject && <button type="button" className="aurora-artifact-import-more" onClick={() => fileRef.current?.click()}><Upload size={14}/> Add or replace project files</button>}
    </section>
  );
  return expanded ? createPortal(canvas, document.body) : canvas;
}
