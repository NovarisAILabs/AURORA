import React, { useEffect, useMemo, useRef, useState, useId } from "react";
import { ArrowUpRight, Check, ExternalLink, SlidersHorizontal } from "lucide-react";
import { isAllowedMcpAppUrl } from "./aurora-mcp-app-policy.js";
import { getApprovedAuroraMcpOrigins } from "../core/aurora-mcp-app-origins.js";
import { auroraApiUrl } from "../lib/aurora-native";
const boundedText = (value, limit = 180) => String(value ?? "").slice(0, limit);
const safeHttpUrl = (value) => { try { const url = new URL(String(value || "")); return url.protocol === "https:" ? url : null; } catch { return null; } };
function MetricCard({ data }) {
  const metrics = Array.isArray(data.metrics) ? data.metrics.slice(0, 6) : [];
  return <div className="aurora-genui-metrics">{metrics.map((metric, index) => <div className="aurora-genui-metric" key={index}><strong>{boundedText(metric?.value, 48)}</strong><span>{boundedText(metric?.label || "Metric", 48)}</span></div>)}</div>;
}
function SliderCard({ data }) {
  const min = Number.isFinite(Number(data.min)) ? Number(data.min) : 0;
  const max = Number.isFinite(Number(data.max)) ? Math.max(min + 1, Number(data.max)) : 100;
  const step = Number.isFinite(Number(data.step)) ? Math.max(0.01, Number(data.step)) : 1;
  const [value, setValue] = useState(Math.min(max, Math.max(min, Number(data.value) || min)));
  return <div className="aurora-genui-slider"><div className="aurora-genui-slider-value"><span>{boundedText(data.label || "Adjust value", 80)}</span><strong>{value}</strong></div><input aria-label={boundedText(data.label || "Adjust value", 80)} type="range" min={min} max={max} step={step} value={value} onChange={event => setValue(Number(event.target.value))}/><div className="aurora-genui-slider-limits"><span>{min}</span><span>{max}</span></div></div>;
}
function ChoiceCard({ data, onAction }) {
  const options = Array.isArray(data.options) ? data.options.slice(0, 8) : [];
  const [selected, setSelected] = useState("");
  return <div className="aurora-genui-choices">{options.map((option, index) => {
    const label = boundedText(typeof option === "string" ? option : option?.label || option?.title, 120);
    return <button type="button" key={index} className={selected === label ? "is-selected" : ""} onClick={() => { setSelected(label); onAction?.(label); }}><span>{label}</span>{selected === label ? <Check size={15}/> : <ArrowUpRight size={14}/>}</button>;
  })}</div>;
}
function BarChart({ data }) {
  const rows = (Array.isArray(data.data) ? data.data : []).slice(0, 10).map(row => ({ label: boundedText(row?.label || row?.name, 42), value: Number(row?.value) })).filter(row => row.label && Number.isFinite(row.value));
  const max = Math.max(1, ...rows.map(row => Math.max(0, row.value)));
  return <div className="aurora-genui-chart">{rows.map((row, index) => <div className="aurora-genui-chart-row" key={index}><span>{row.label}</span><div><i style={{ width: Math.max(1, row.value / max * 100) + "%" }}/></div><strong>{row.value.toLocaleString()}</strong></div>)}</div>;
}
export function AuroraGenerativeCard({ data, onAction }) {
  if (!data || typeof data !== "object") return null;
  const title = boundedText(data.title || "Interactive response", 100), description = boundedText(data.description, 300), type = String(data.component || data.variant || "");
  return <section className="aurora-genui-card" aria-label={title}><div className="aurora-genui-heading"><span><SlidersHorizontal size={15}/></span><strong>{title}</strong></div>{description && <p>{description}</p>}
    {type === "metrics" && <MetricCard data={data}/>}
    {type === "slider" && <SliderCard data={data}/>}
    {type === "choices" && <ChoiceCard data={data} onAction={onAction}/>}
    {type === "bar-chart" && <BarChart data={data}/>}
    {type === "comparison" && <div className="aurora-genui-comparison">{(Array.isArray(data.options) ? data.options : []).slice(0, 4).map((item, index) => <article key={index}><strong>{boundedText(item?.title || item?.label, 80)}</strong><p>{boundedText(item?.description || item?.text, 220)}</p></article>)}</div>}
    {!["metrics", "slider", "choices", "bar-chart", "comparison"].includes(type) && <p>This interactive component type is not supported yet.</p>}
  </section>;
}
const MCP_APP_APPROVAL_KEY = "aurora-mcp-approved-apps-v1";
function appApprovalKey(data) { return String(data?.serverId || "") + "::" + String(data?.resourceUri || ""); }
function readAppApproval(data) { try { return JSON.parse(localStorage.getItem(MCP_APP_APPROVAL_KEY) || "[]").includes(appApprovalKey(data)); } catch { return false; } }
function writeAppApproval(data, approved) {
  try {
    const current = JSON.parse(localStorage.getItem(MCP_APP_APPROVAL_KEY) || "[]");
    const key = appApprovalKey(data), next = Array.isArray(current) ? current.filter(item => item !== key) : [];
    if (approved) next.push(key);
    localStorage.setItem(MCP_APP_APPROVAL_KEY, JSON.stringify(next.slice(-40)));
  } catch {}
}
function cspOrigins(values) {
  return (Array.isArray(values) ? values : []).map(value => {
    try { const url = new URL(String(value)); return url.protocol === "https:" ? url.origin : ""; } catch { return ""; }
  }).filter(Boolean).filter((value, index, list) => list.indexOf(value) === index).slice(0, 12);
}
function withMcpAppCsp(html, csp = {}) {
  const scripts = cspOrigins(csp.resourceDomains), connects = cspOrigins(csp.connectDomains);
  const frames = cspOrigins(csp.frameDomains), bases = cspOrigins(csp.baseUriDomains);
  const policy = [
    "default-src 'none'",
    "script-src 'unsafe-inline' " + scripts.join(" "),
    "style-src 'unsafe-inline' " + scripts.join(" "),
    "img-src data: blob: " + scripts.join(" "),
    "font-src data: " + scripts.join(" "),
    "media-src blob: " + scripts.join(" "),
    "connect-src " + connects.join(" "),
    "frame-src " + (frames.length ? frames.join(" ") : "'none'"),
    "base-uri " + (bases.length ? bases.join(" ") : "'none'"),
    "form-action 'none'",
    "object-src 'none'"
  ].join("; ");
  const meta = '<meta http-equiv="Content-Security-Policy" content="' + policy.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '">';
  return /<head(?:\s[^>]*)?>/i.test(html) ? html.replace(/<head(?:\s[^>]*)?>/i, match => match + meta) : meta + html;
}
export function AuroraMcpAppCard({ data, allowedOrigins = [], accessToken = "", onAction }) {
  const [deviceApprovedOrigins, setDeviceApprovedOrigins] = useState(() => getApprovedAuroraMcpOrigins());
  const [approvedApp, setApprovedApp] = useState(() => readAppApproval(data));
  const [html, setHtml] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [height, setHeight] = useState(360);
  const [initialized, setInitialized] = useState(false);
  const frameRef = useRef(null);
  const initializedRef = useRef(false);
  const dataRef = useRef(data); dataRef.current = data;
  const accessTokenRef = useRef(accessToken); accessTokenRef.current = accessToken;
  const onActionRef = useRef(onAction); onActionRef.current = onAction;
  const standardApp = Boolean(data?.serverId && typeof data?.resourceUri === "string" && data.resourceUri.startsWith("ui://"));
  useEffect(() => { const sync = () => setDeviceApprovedOrigins(getApprovedAuroraMcpOrigins()); window.addEventListener("aurora-mcp-origins-updated", sync); return () => window.removeEventListener("aurora-mcp-origins-updated", sync); }, []);
  useEffect(() => { setApprovedApp(readAppApproval(data)); setHtml(""); setError(""); setInitialized(false); initializedRef.current = false; }, [data?.serverId, data?.resourceUri]);
  useEffect(() => {
    if (!standardApp || !approvedApp || !accessToken) return undefined;
    let cancelled = false;
    setLoading(true); setError("");
    fetch(auroraApiUrl("/api/mcp/app-resource"), {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
      body: JSON.stringify({ serverId: data.serverId, resourceUri: data.resourceUri }), cache: "no-store"
    }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not load this MCP app.");
      return result;
    }).then(result => {
      if (!cancelled) { setHtml(withMcpAppCsp(String(result.html || ""), result.csp || {})); }
    }).catch(reason => { if (!cancelled) setError(reason.message || "MCP app resource could not be loaded."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [standardApp, approvedApp, accessToken, data?.serverId, data?.resourceUri]);
  useEffect(() => {
    if (!standardApp || !html) return undefined;
    const frame = frameRef.current;
    const send = message => frame?.contentWindow?.postMessage(message, "*");
    const notify = (method, params = {}) => send({ jsonrpc: "2.0", method, params });
    const respond = (id, result) => send({ jsonrpc: "2.0", id, result });
    const fail = (id, message) => send({ jsonrpc: "2.0", id, error: { code: -32000, message: boundedText(message, 240) } });
    const handle = async event => {
      if (event.source !== frame?.contentWindow) return;
      const message = event.data;
      if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") return;
      const id = message.id;
      if (message.method === "ui/initialize" && id !== undefined) {
        respond(id, { protocolVersion: "2025-11-25", hostInfo: { name: "AURORA", version: "1.0.0" },
          hostCapabilities: {}, hostContext: { theme: "dark", displayMode: "inline", platform: "web",
            locale: navigator.language || "en", containerDimensions: { width: frame?.clientWidth || 640, height } } });
        return;
      }
      if (message.method === "ui/notifications/initialized") {
        initializedRef.current = true; setInitialized(true);
        notify("ui/notifications/tool-input", { arguments: dataRef.current.arguments || {} });
        if (dataRef.current.toolResult) notify("ui/notifications/tool-result", { content: dataRef.current.toolResult.content || [], structuredContent: dataRef.current.toolResult.structuredContent || undefined, isError: Boolean(dataRef.current.toolResult.isError) });
        return;
      }
      if (message.method === "ui/notifications/size-changed") {
        const next = Number(message.params?.height || message.params?.size?.height);
        if (Number.isFinite(next)) setHeight(Math.max(180, Math.min(1000, Math.round(next))));
        return;
      }
      if (message.method === "notifications/message") return;
      if (!initializedRef.current && message.method !== "ui/initialize" && message.method !== "ui/notifications/initialized") { if (id !== undefined) fail(id, "The MCP app host handshake is not complete."); return; }
      if (message.method === "ui/update-model-context" && id !== undefined) {
        const contextText = message.params?.content?.filter?.(part => part?.type === "text").map(part => part.text).join("\\n");
        if (typeof contextText === "string" && contextText.trim()) onActionRef.current?.("App context: " + boundedText(contextText.trim(), 1000));
        respond(id, {}); return;
      }
      if (message.method === "ui/message") {
        const text = message.params?.content?.filter?.(part => part?.type === "text").map(part => part.text).join("\\n") || message.params?.message;
        if (typeof text === "string" && text.trim()) onActionRef.current?.(boundedText(text.trim(), 1200));
        if (id !== undefined) respond(id, {});
        return;
      }
      if (message.method === "ui/open-link" && id !== undefined) {
        let target = "";
        try { const url = new URL(String(message.params?.url || "")); if (url.protocol === "https:") target = url.href; } catch {}
        if (!target || !window.confirm("This connected app wants to open an external link. Continue?")) { fail(id, "Opening this link was cancelled."); return; }
        window.open(target, "_blank", "noopener,noreferrer"); respond(id, {});
        return;
      }
      if (message.method === "tools/call" && id !== undefined) {
        const name = String(message.params?.name || "");
        if (!name || !window.confirm("Connected app requests permission to run the MCP tool '" + name.slice(0, 100) + "'. Allow this action?")) { fail(id, "Tool call was not approved."); return; }
        try {
          const response = await fetch(auroraApiUrl("/api/mcp/app-tool-call"), {
            method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessTokenRef.current },
            body: JSON.stringify({ serverId: dataRef.current.serverId, resourceUri: dataRef.current.resourceUri, toolName: name, arguments: message.params?.arguments || {} })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "MCP tool call failed.");
          respond(id, result.result || {});
          const content = Array.isArray(result.result?.content) ? result.result.content : [];
          notify("ui/notifications/tool-result", { content, structuredContent: result.result?.structuredContent, isError: false });
        } catch (reason) { fail(id, reason.message || "MCP tool call failed."); }
        return;
      }
      if (id !== undefined) fail(id, "This MCP Apps host method is not supported.");
    };
    window.addEventListener("message", handle);
    return () => { window.removeEventListener("message", handle); if (initializedRef.current) notify("ui/resource-teardown", {}); initializedRef.current = false; };
  }, [standardApp, html, accessToken, data?.serverId, data?.resourceUri]);
  if (standardApp) {
    if (!approvedApp) return <section className="aurora-mcp-app-card"><strong>{boundedText(data.title || "Connected app", 100)}</strong><p>This MCP server declares an interactive UI resource: <code>{boundedText(data.resourceUri, 180)}</code>. Approve this app on this device before loading it.</p><button type="button" className="setting-row" onClick={() => { writeAppApproval(data, true); setApprovedApp(true); }}>Approve and load app</button></section>;
    if (!accessToken) return <section className="aurora-mcp-app-card"><strong>{boundedText(data.title || "Connected app", 100)}</strong><p>Sign in to load this connected app.</p></section>;
    if (loading) return <section className="aurora-mcp-app-card"><strong>{boundedText(data.title || "Connected app", 100)}</strong><p>Loading the approved MCP UI resource…</p></section>;
    if (error) return <section className="aurora-mcp-app-card"><strong>{boundedText(data.title || "Connected app", 100)}</strong><p>{error}</p><button type="button" onClick={() => { writeAppApproval(data, false); setApprovedApp(false); }}>Revoke app approval</button></section>;
    return <section className="aurora-mcp-app-card"><div className="aurora-mcp-app-heading"><strong>{boundedText(data.title || "Connected app", 100)}</strong><span>{initialized ? "Connected MCP App" : "Starting secure app…"}</span></div><iframe ref={frameRef} title={boundedText(data.title || "MCP app", 100)} srcDoc={html} height={height} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts"/><small>Sandboxed MCP App · every tool call requires your approval</small><button type="button" onClick={() => { writeAppApproval(data, false); setApprovedApp(false); setHtml(""); }}>Revoke app approval</button></section>;
  }
  const effectiveAllowedOrigins = useMemo(() => [...new Set([...allowedOrigins, ...deviceApprovedOrigins])], [allowedOrigins, deviceApprovedOrigins]);
  const url = useMemo(() => safeHttpUrl(data?.url), [data?.url]), allowed = Boolean(url && isAllowedMcpAppUrl(url.href, effectiveAllowedOrigins, window.location.origin));
  const generatedId = useId(), frameIdRef = useRef(data.frameId || "aurora-mcp-app-" + generatedId.replace(/[^a-zA-Z0-9_-]/g, "")), frameId = frameIdRef.current;
  useEffect(() => {
    if (!allowed) return undefined;
    const handleMessage = event => {
      if (event.source !== document.getElementById(frameId)?.contentWindow || event.origin !== url.origin) return;
      const payload = event.data;
      if (!payload || typeof payload !== "object" || payload.protocol !== "aurora-mcp-app") return;
      if (payload.type === "resize") { const next = Number(payload.height); if (Number.isFinite(next)) setHeight(Math.max(180, Math.min(900, Math.round(next)))); }
      if (payload.type === "action" && typeof payload.label === "string") onAction?.(boundedText(payload.label, 120));
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [allowed, frameId, onAction, url]);
  if (!allowed) return <section className="aurora-mcp-app-card"><strong>{boundedText(data?.title || "Connected app", 100)}</strong><p>{error || "This app is unavailable until its HTTPS origin is explicitly approved in AURORA configuration."}</p>{url && <button type="button" onClick={() => window.open(url.href, "_blank", "noopener,noreferrer")}>Open app separately <ExternalLink size={13}/></button>}</section>;
  return <section className="aurora-mcp-app-card"><div className="aurora-mcp-app-heading"><strong>{boundedText(data.title || "Connected app", 100)}</strong><span>Sandboxed app</span></div><iframe id={frameId} title={boundedText(data.title || "MCP app", 100)} src={url.href} height={height} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts" onError={() => setError("The embedded app could not be loaded.")}/><small>External app · isolated from AURORA's page and account data</small></section>;
}
