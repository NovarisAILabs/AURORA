import React, { useEffect, useMemo, useRef, useState, useId } from "react";
import { ArrowUpRight, Check, ExternalLink, SlidersHorizontal } from "lucide-react";
import { isAllowedMcpAppUrl } from "./aurora-mcp-app-policy.js";
import { getApprovedAuroraMcpOrigins } from "../core/aurora-mcp-app-origins.js";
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
export function AuroraMcpAppCard({ data, allowedOrigins = [], onAction }) {
  const [deviceApprovedOrigins, setDeviceApprovedOrigins] = useState(() => getApprovedAuroraMcpOrigins());
  useEffect(() => { const sync = () => setDeviceApprovedOrigins(getApprovedAuroraMcpOrigins()); window.addEventListener("aurora-mcp-origins-updated", sync); return () => window.removeEventListener("aurora-mcp-origins-updated", sync); }, []);
  const effectiveAllowedOrigins = useMemo(() => [...new Set([...allowedOrigins, ...deviceApprovedOrigins])], [allowedOrigins, deviceApprovedOrigins]);
  const url = useMemo(() => safeHttpUrl(data?.url), [data?.url]), allowed = Boolean(url && isAllowedMcpAppUrl(url.href, effectiveAllowedOrigins, window.location.origin));
  const [height, setHeight] = useState(360), [blocked, setBlocked] = useState(false);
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
  if (!allowed) return <section className="aurora-mcp-app-card"><strong>{boundedText(data?.title || "Connected app", 100)}</strong><p>{blocked ? "The embedded app could not be loaded." : "This app is unavailable until its HTTPS origin is explicitly approved in AURORA configuration."}</p>{url && <button type="button" onClick={() => window.open(url.href, "_blank", "noopener,noreferrer")}>Open app separately <ExternalLink size={13}/></button>}</section>;
  return <section className="aurora-mcp-app-card"><div className="aurora-mcp-app-heading"><strong>{boundedText(data.title || "Connected app", 100)}</strong><span>Sandboxed app</span></div><iframe id={frameId} title={boundedText(data.title || "MCP app", 100)} src={url.href} height={height} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-forms allow-same-origin" onError={() => setBlocked(true)}/><small>External app · isolated from AURORA's page and account data</small></section>;
}
