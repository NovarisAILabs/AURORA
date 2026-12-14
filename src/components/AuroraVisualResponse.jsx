import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { safeVisualUrl } from "../core/aurora-visual-response-engine.js";

function VisualImage({ image, onOpen }) {
  const [failed, setFailed] = useState(false);
  const [usingOriginal, setUsingOriginal] = useState(false);
  if (!image?.url) return null;
  const previewUrl = image.thumbnailUrl || image.url;
  const originalUrl = image.originalUrl && image.originalUrl !== previewUrl ? image.originalUrl : "";
  const imageSource = usingOriginal && originalUrl ? originalUrl : previewUrl;
  const handleImageError = () => {
    if (!usingOriginal && originalUrl) setUsingOriginal(true);
    else setFailed(true);
  };
  return <button type="button" className="aurora-visual-image" onClick={onOpen} disabled={failed} aria-label={"Open image preview: " + image.title}>
    {!failed ? <img src={imageSource} alt={image.alt || image.title} loading="lazy" decoding="async" referrerPolicy="no-referrer" style={image.width && image.height ? { aspectRatio: image.width + " / " + image.height } : undefined} onError={handleImageError}/> : <span className="aurora-visual-image-fallback">Image unavailable · open source</span>}
    <span className="aurora-visual-image-caption"><strong>{image.title}</strong>{image.caption && <small>{image.caption}</small>}</span>
  </button>;
}
export function AuroraVisualImageCard({ image }) {
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [fullFailed, setFullFailed] = useState(false);
  const [fullSource, setFullSource] = useState(image?.originalUrl || image?.url || "");
  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (event.key === "Escape") setOpen(false); };
    window.history.pushState({ ...(window.history.state || {}), auroraImagePreview: true }, "");
    const onBack = () => setOpen(false);
    window.addEventListener("keydown", close);
    window.addEventListener("popstate", onBack);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("popstate", onBack); if (window.history.state?.auroraImagePreview) window.history.back(); };
  }, [open]);
  if (!image?.url) return null;
  const sourceUrl = safeVisualUrl(image.sourceUrl);
  return <>
    <VisualImage image={image} onOpen={() => setOpen(true)}/>
    {open && <div className="aurora-image-lightbox" role="dialog" aria-modal="true" aria-label={image.title} onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <button type="button" className="aurora-image-lightbox-close" onClick={() => setOpen(false)} aria-label="Close image preview"><X size={22}/></button>
      <div className="aurora-image-lightbox-content">{!fullFailed ? <img className={zoomed ? "is-zoomed" : ""} src={fullSource} alt={image.alt || image.title} onClick={() => setZoomed(value => !value)} onError={() => { if (fullSource !== image.url) setFullSource(image.url); else setFullFailed(true); }}/> : <div className="aurora-visual-image-fallback">The full-size image could not be loaded. The preview and source details are still available.</div>}<button type="button" className="aurora-image-zoom-toggle" onClick={() => setZoomed(value => !value)} disabled={fullFailed}>{zoomed ? "Fit image" : "Zoom image"}</button><div className="aurora-image-lightbox-meta"><strong>{image.title}</strong>{image.caption && <p>{image.caption}</p>}
        {image.generated && <small>AI-generated image</small>}
        {!image.generated && (image.creator || image.attribution || image.publisher || image.license) && <small>{[image.creator, image.attribution, image.publisher, image.license].filter(Boolean).join(" · ")}</small>}
        {image.originalUrl && <a href={image.originalUrl} target="_blank" rel="noopener noreferrer">Open original image <ArrowUpRight size={14}/></a>}{sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer">Open source page <ArrowUpRight size={14}/></a>}{image.mimeType && <small>Format: {image.mimeType}</small>}{image.retrievedAt && <small>Retrieved: {image.retrievedAt}</small>}
      </div></div>
    </div>}
  </>;
}
function chartPoint(cx, cy, radius, angle) {
  const radians = (angle - 90) * Math.PI / 180;
  return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)];
}
function chartArc(start, end, radius = 88) {
  const [sx, sy] = chartPoint(110, 110, radius, end);
  const [ex, ey] = chartPoint(110, 110, radius, start);
  const large = end - start > 180 ? 1 : 0;
  return `M 110 110 L ${sx} ${sy} A ${radius} ${radius} 0 ${large} 0 ${ex} ${ey} Z`;
}
function ChartVisual({ data }) {
  const rows = data.data || [];
  const values = rows.map(row => Number(row.value));
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const chartType = data.chartType || "bar";
  if (["pie", "donut"].includes(chartType)) {
    const positive = rows.filter(row => row.value > 0);
    const total = positive.reduce((sum, row) => sum + row.value, 0) || 1;
    let cursor = 0;
    const slices = positive.map(row => {
      const start = cursor, end = cursor + row.value / total * 360;
      cursor = end;
      return { ...row, start, end, percent: row.value / total * 100 };
    });
    return <div className="aurora-visual-chart"><div className="aurora-visual-chart-plot"><svg viewBox="0 0 220 220" role="img" aria-label={data.title + " pie chart"}>{slices.map((slice, index) => slice.percent >= 99.99 ? <circle key={index} cx="110" cy="110" r={chartType === "donut" ? 82 : 88} className={"aurora-chart-slice slice-" + (index % 6)}><title>{slice.label}: {slice.value}{data.unit ? " " + data.unit : ""} (100%)</title></circle> : <path key={index} d={chartArc(slice.start, slice.end, chartType === "donut" ? 82 : 88)} className={"aurora-chart-slice slice-" + (index % 6)}><title>{slice.label}: {slice.value}{data.unit ? " " + data.unit : ""} ({slice.percent.toFixed(1)}%)</title></path>)}{chartType === "donut" && <circle cx="110" cy="110" r="48" className="aurora-chart-donut-hole"/>}</svg></div><div className="aurora-visual-chart-legend">{slices.map((slice,index)=><div key={index}><i className={"aurora-chart-swatch slice-" + (index % 6)}/><span>{slice.label}</span><strong>{slice.value.toLocaleString()}{data.unit ? " " + data.unit : ""}</strong></div>)}</div></div>;
  }
  if (["line", "area", "scatter"].includes(chartType)) {
    const points = rows.map((row,index) => ({ ...row, x: rows.length < 2 ? 320 : 38 + index * 564 / (rows.length - 1), y: 218 - ((row.value - min) / Math.max(1, max - min)) * 180 }));
    const coordinates = points.map(point => point.x + "," + point.y).join(" ");
    const area = "38,218 " + coordinates + " 602,218";
    return <div className="aurora-visual-chart"><svg className="aurora-visual-chart-line" viewBox="0 0 640 270" role="img" aria-label={data.title + " " + chartType + " chart"}><path d="M38 38 V218 H602" className="aurora-chart-axis"/>{chartType === "area" && <polygon points={area} className="aurora-chart-area"/>}{chartType !== "scatter" && <polyline points={coordinates} className="aurora-chart-line-path"/>}{points.map((point,index)=><g key={index}><circle cx={point.x} cy={point.y} r="5" className="aurora-chart-point"><title>{point.label}: {point.value}{data.unit ? " " + data.unit : ""}</title></circle><text x={point.x} y="244" textAnchor="middle" className="aurora-chart-label-svg">{point.label.slice(0,14)}</text></g>)}</svg></div>;
  }
  return <div className="aurora-visual-chart aurora-visual-chart-bars">{rows.map((row,index)=><div className="aurora-chart-row" key={index}><span>{row.label}</span><div><i style={{width:Math.max(1,Math.max(0,row.value)/max*100)+"%"}}/></div><strong>{row.value.toLocaleString()}{data.unit ? " " + data.unit : ""}</strong></div>)}</div>;
}
function GalleryCarousel({ images, title }) {
  const rail = useRef(null);
  const [active, setActive] = useState(0);
  const go = direction => {
    const next = Math.max(0, Math.min(images.length - 1, active + direction));
    setActive(next);
    rail.current?.children[next]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  };
  return <div className="aurora-gallery-carousel">
    <button type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Previous image"><ChevronLeft size={18}/></button>
    <div className="aurora-gallery-carousel-rail" ref={rail} onScroll={event => {
      const node = event.currentTarget, children = Array.from(node.children);
      const nearest = children.reduce((best, child, index) => Math.abs(child.offsetLeft - node.scrollLeft) < Math.abs(children[best].offsetLeft - node.scrollLeft) ? index : best, 0);
      setActive(nearest);
    }}>{images.map((image, index) => <div className="aurora-gallery-carousel-item" key={image.url + index}><AuroraVisualImageCard image={image}/></div>)}</div>
    <button type="button" onClick={() => go(1)} disabled={active >= images.length - 1} aria-label="Next image"><ChevronRight size={18}/></button>
    <div className="aurora-gallery-carousel-dots" aria-label={title + " image position"}>{images.map((image,index)=><button type="button" key={image.url + index} className={active === index ? "is-active" : ""} onClick={() => go(index-active)} aria-label={"Show image " + (index+1)}/>)}</div>
  </div>;
}
function weatherGlyph(description = "") {
  const value = String(description).toLowerCase();
  if (/thunder|storm/.test(value)) return "⛈️";
  if (/rain|drizzle|shower/.test(value)) return "🌧️";
  if (/snow/.test(value)) return "❄️";
  if (/fog/.test(value)) return "🌫️";
  if (/overcast|cloud/.test(value)) return "☁️";
  return "☀️";
}
function weatherDayLabel(value) {
  if (!value) return "—";
  const date = new Date(value + "T12:00:00");
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date);
}
function WeatherInsightCard({ data }) {
  const updated = data.updatedAt ? new Date(data.updatedAt) : null;
  const updatedLabel = updated && !Number.isNaN(updated.getTime())
    ? "Updated " + new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(updated)
    : "Latest available conditions";
  return <section className="aurora-weather-card" aria-label={"Weather in " + data.location}>
    <header className="aurora-weather-card-header">
      <div><span className="aurora-weather-eyebrow">AURORA WEATHER</span><strong>{data.location}</strong></div>
      <span className="aurora-weather-live"><i/> LIVE CONDITIONS</span>
    </header>
    <div className="aurora-weather-current">
      <div className="aurora-weather-main"><span className="aurora-weather-glyph" aria-hidden="true">{weatherGlyph(data.condition)}</span>
        <div><strong>{Math.round(data.temperature)}{data.temperatureUnit}</strong><span>{data.condition}</span></div>
      </div>
      <div className="aurora-weather-feels">Feels like {data.feelsLike === null ? "—" : Math.round(data.feelsLike) + data.temperatureUnit}</div>
    </div>
    <div className="aurora-weather-metrics">
      <div><span>Humidity</span><strong>{data.humidity === null ? "—" : data.humidity + "%"}</strong></div>
      <div><span>Wind</span><strong>{data.windSpeed === null ? "—" : data.windSpeed + " " + data.windUnit}</strong></div>
      <div><span>Rain now</span><strong>{data.precipitation === null ? "—" : data.precipitation + " mm"}</strong></div>
    </div>
    {data.forecast?.length > 0 && <div className="aurora-weather-forecast">
      <div className="aurora-weather-forecast-title">3-DAY FORECAST</div>
      <div className="aurora-weather-forecast-grid">{data.forecast.map((day, index) => <div className="aurora-weather-day" key={day.date || index}>
        <span>{weatherDayLabel(day.date)}</span><i aria-hidden="true">{weatherGlyph(day.description)}</i><small>{day.description}</small>
        <strong>{day.high === null ? "—" : Math.round(day.high) + "°"} <em>{day.low === null ? "—" : Math.round(day.low) + "°"}</em></strong>
        <small className="aurora-weather-rain">{day.rainChance === null ? "Rain —" : "Rain " + day.rainChance + "%"}</small>
      </div>)}</div>
    </div>}
    <footer className="aurora-weather-card-footer"><span>Source: Open-Meteo</span><span>{updatedLabel}</span></footer>
  </section>;
}

export function AuroraVisualProtocolBlock({ data }) {
  if (!data) return null;
  if (data.type === "weather") return <WeatherInsightCard data={data}/>;
  if (data.type === "image") return <AuroraVisualImageCard image={data.image}/>;
  if (data.type === "chart") return <section className="aurora-visual-protocol-card" aria-label={data.title}><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<ChartVisual data={data}/></section>;
  if (data.type === "gallery") return <section className={"aurora-visual-gallery layout-" + data.layout} aria-label={data.title}>
    <header><strong>{data.title}</strong>{data.description && <p>{data.description}</p>}</header>
    {data.layout === "carousel" ? <GalleryCarousel images={data.images} title={data.title}/> : <div className="aurora-visual-gallery-grid">{data.images.map((image, index) => <AuroraVisualImageCard image={image} key={image.url + index}/>)}</div>}
  </section>;
  if (data.type === "comparison") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<div className="aurora-visual-comparison">{data.items.map((item, index) => <article key={index}>{item.image && <AuroraVisualImageCard image={item.image}/>}<strong>{item.title}</strong><p>{item.description}</p></article>)}</div></section>;
  if (data.type === "table") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<div className="aurora-visual-table-wrap" role="region" aria-label={data.title} tabIndex="0"><table><thead><tr>{data.headers.map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead><tbody>{data.rows.map((row, index) => <tr key={index}>{data.headers.map((_, col) => <td key={col}>{row[col] || "—"}</td>)}</tr>)}</tbody></table></div></section>;
  if (data.type === "timeline" || data.type === "diagram" || data.type === "flow") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<ol className={"aurora-visual-sequence " + (data.type === "timeline" ? "is-timeline" : "")}>{data.steps.map((step, index) => <li key={index}><span>{index + 1}</span><div><strong>{step.title}</strong>{step.date && <small>{step.date}</small>}{step.text && <p>{step.text}</p>}</div></li>)}</ol></section>;
  if (data.type === "expandable") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}{data.sections.map((section, index) => <details className="aurora-visual-expandable" key={index}><summary>{section.title}</summary><p>{section.content}</p></details>)}</section>;
  if (data.type === "source") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<div className="aurora-visual-source-list">{data.sources.map((source, index) => <a href={source.url} target="_blank" rel="noopener noreferrer" key={source.url + index}><span><strong>{source.title}</strong><small>{source.publisher || source.publishedAt || new URL(source.url).hostname}</small></span><ArrowUpRight size={15}/></a>)}</div></section>;
  return null;
}
