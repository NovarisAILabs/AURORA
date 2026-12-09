import React, { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { safeVisualUrl } from "../core/aurora-visual-response-engine.js";

function VisualImage({ image, onOpen }) {
  const [failed, setFailed] = useState(false);
  if (!image?.url) return null;
  return <button type="button" className="aurora-visual-image" onClick={onOpen} disabled={failed} aria-label={"Open image preview: " + image.title}>
    {!failed ? <img src={image.thumbnailUrl || image.url} alt={image.alt || image.title} loading="lazy" decoding="async" style={image.width && image.height ? { aspectRatio: image.width + " / " + image.height } : undefined} onError={() => setFailed(true)}/> : <span className="aurora-visual-image-fallback">Image unavailable</span>}
    <span className="aurora-visual-image-caption"><strong>{image.title}</strong>{image.caption && <small>{image.caption}</small>}</span>
  </button>;
}
export function AuroraVisualImageCard({ image }) {
  const [open, setOpen] = useState(false);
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
      <div className="aurora-image-lightbox-content"><img src={image.url} alt={image.alt || image.title}/><div className="aurora-image-lightbox-meta"><strong>{image.title}</strong>{image.caption && <p>{image.caption}</p>}
        {image.generated && <small>AI-generated image</small>}
        {!image.generated && (image.creator || image.attribution || image.publisher || image.license) && <small>{[image.creator, image.attribution, image.publisher, image.license].filter(Boolean).join(" · ")}</small>}
        {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer">Open original source <ArrowUpRight size={14}/></a>}
      </div></div>
    </div>}
  </>;
}
export function AuroraVisualProtocolBlock({ data }) {
  if (!data) return null;
  if (data.type === "image") return <AuroraVisualImageCard image={data.image}/>;
  if (data.type === "gallery") return <section className={"aurora-visual-gallery layout-" + data.layout} aria-label={data.title}>
    <header><strong>{data.title}</strong>{data.description && <p>{data.description}</p>}</header>
    <div className="aurora-visual-gallery-grid">{data.images.map((image, index) => <AuroraVisualImageCard image={image} key={image.url + index}/>)}</div>
  </section>;
  if (data.type === "comparison") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<div className="aurora-visual-comparison">{data.items.map((item, index) => <article key={index}>{item.image && <AuroraVisualImageCard image={item.image}/>}<strong>{item.title}</strong><p>{item.description}</p></article>)}</div></section>;
  if (data.type === "table") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<div className="aurora-visual-table-wrap" role="region" aria-label={data.title} tabIndex="0"><table><thead><tr>{data.headers.map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead><tbody>{data.rows.map((row, index) => <tr key={index}>{data.headers.map((_, col) => <td key={col}>{row[col] || "—"}</td>)}</tr>)}</tbody></table></div></section>;
  if (data.type === "timeline" || data.type === "diagram" || data.type === "flow") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<ol className={"aurora-visual-sequence " + (data.type === "timeline" ? "is-timeline" : "")}>{data.steps.map((step, index) => <li key={index}><span>{index + 1}</span><div><strong>{step.title}</strong>{step.date && <small>{step.date}</small>}{step.text && <p>{step.text}</p>}</div></li>)}</ol></section>;
  if (data.type === "expandable") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}{data.sections.map((section, index) => <details className="aurora-visual-expandable" key={index}><summary>{section.title}</summary><p>{section.content}</p></details>)}</section>;
  if (data.type === "source") return <section className="aurora-visual-protocol-card"><h4>{data.title}</h4>{data.description && <p>{data.description}</p>}<div className="aurora-visual-source-list">{data.sources.map((source, index) => <a href={source.url} target="_blank" rel="noopener noreferrer" key={source.url + index}><span><strong>{source.title}</strong><small>{source.publisher || source.publishedAt || new URL(source.url).hostname}</small></span><ArrowUpRight size={15}/></a>)}</div></section>;
  return null;
}
