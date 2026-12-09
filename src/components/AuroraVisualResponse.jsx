import React, { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, X, Maximize2 } from "lucide-react";
import { safeAuroraSourceUrl, validateAuroraVisualBlock } from "../core/aurora-visual-response-engine.js";
import "./AuroraVisualResponse.css";
export function AuroraImageCard({ image, compact = false }) {
  const [open, setOpen] = useState(false), [failed, setFailed] = useState(false);
  const safe = validateAuroraVisualBlock({ type:"image", image });
  const item = safe?.image;
  useEffect(() => { if (!open) return undefined; const close = e => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [open]);
  if (!item) return <span className="aurora-image-fallback">Image unavailable</span>;
  return <><figure className={"aurora-visual-image"+(compact?" is-compact":"")}>
    {!failed ? <button type="button" className="aurora-visual-image-open" onClick={() => setOpen(true)} aria-label={"Preview image: "+item.alt}>
      <img src={item.url} alt={item.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}/><span className="aurora-image-expand"><Maximize2 size={15}/></span>
    </button> : <div className="aurora-image-fallback" role="img" aria-label={item.alt}>Image preview unavailable</div>}
    {(item.title || item.caption || item.creator || item.provider) && <figcaption>{item.title && <strong>{item.title}</strong>}{item.caption && <span>{item.caption}</span>}
      {(item.creator || item.provider || item.license) && <small>{[item.creator,item.provider,item.license].filter(Boolean).join(" · ")}</small>}
      {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Original source <ArrowUpRight size={12}/></a>}
      {item.origin === "generated" && <small>AI-generated image</small>}
    </figcaption>}
  </figure>
  {open && <div className="aurora-image-lightbox" role="dialog" aria-modal="true" aria-label={item.title || "Image preview"} onMouseDown={e => { if(e.target===e.currentTarget)setOpen(false); }}>
    <button type="button" className="aurora-lightbox-close" onClick={() => setOpen(false)} aria-label="Close image preview"><X/></button>
    <div className="aurora-lightbox-content"><img src={item.url} alt={item.alt}/>{(item.title||item.caption||item.sourceUrl) && <div><strong>{item.title}</strong>{item.caption && <p>{item.caption}</p>}{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Open original source <ArrowUpRight size={13}/></a>}</div>}</div>
  </div>}</>;
}
function VisualGallery({ block }) {
  const [index,setIndex]=useState(0), images=block.images||[];
  if(block.layout==="carousel") { const item=images[index]; return <section className="aurora-visual-gallery is-carousel" aria-label={block.title||"Image gallery"}><AuroraImageCard image={item}/><div className="aurora-gallery-controls"><button type="button" aria-label="Previous image" disabled={index===0} onClick={()=>setIndex(i=>i-1)}><ChevronLeft/></button><span>{index+1} / {images.length}</span><button type="button" aria-label="Next image" disabled={index===images.length-1} onClick={()=>setIndex(i=>i+1)}><ChevronRight/></button></div></section>; }
  return <section className={"aurora-visual-gallery layout-"+block.layout} aria-label={block.title||"Image gallery"}>{images.map((image,i)=><AuroraImageCard key={image.url+i} image={image} compact/>)}</section>;
}
function Chart({block}) {
  const rows=block.data||[], max=Math.max(1,...rows.map(r=>Math.max(0,r.value)));
  if(block.chartType==="line"||block.chartType==="area") {
    const width=640,height=210,pad=24,coords=rows.map((r,i)=>({x:pad+(rows.length===1?0:i*(width-2*pad)/(rows.length-1)),y:height-pad-(r.value/max)*(height-2*pad)}));
    const points=coords.map(p=>p.x+","+p.y).join(" ");
    return <section className="aurora-visual-chart"><h4>{block.title}</h4>{block.description&&<p>{block.description}</p>}<svg viewBox={"0 0 "+width+" "+height} role="img" aria-label={(block.title||"Chart")+" line chart"}><polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>{coords.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="4" fill="currentColor"><title>{rows[i].label}: {rows[i].value}{block.unit}</title></circle>)}</svg><div className="aurora-chart-labels">{rows.map(r=><span key={r.label}>{r.label}</span>)}</div></section>;
  }
  return <section className="aurora-visual-chart"><h4>{block.title}</h4>{block.description&&<p>{block.description}</p>}{rows.map(row=><div className="aurora-visual-bar" key={row.label}><span>{row.label}</span><div><i style={{width:Math.max(1,Math.max(0,row.value)/max*100)+"%"}}/></div><strong>{row.value.toLocaleString()}{block.unit}</strong></div>)}{block.sourceUrl&&<a href={block.sourceUrl} target="_blank" rel="noopener noreferrer">Data source <ArrowUpRight size={12}/></a>}</section>;
}
export function AuroraVisualBlock({data}) {
  const block=validateAuroraVisualBlock(data);
  if(!block)return null;
  if(block.type==="image")return <AuroraImageCard image={block.image}/>;
  if(block.type==="gallery")return <><h4 className="aurora-visual-block-title">{block.title}</h4>{block.description&&<p>{block.description}</p>}<VisualGallery block={block}/></>;
  if(block.type==="chart")return <Chart block={block}/>;
  if(block.type==="table")return <section className="aurora-visual-table"><h4>{block.title}</h4>{block.description&&<p>{block.description}</p>}<div><table><thead><tr>{block.columns.map((c,i)=><th key={i}>{c}</th>)}</tr></thead><tbody>{block.rows.map((r,i)=><tr key={i}>{block.columns.map((_,j)=><td key={j}>{r[j]||"—"}</td>)}</tr>)}</tbody></table></div></section>;
  if(block.type==="timeline"||block.type==="diagram")return <section className="aurora-visual-timeline"><h4>{block.title}</h4>{block.description&&<p>{block.description}</p>}<ol>{block.items.map((item,i)=><li key={i}><strong>{item.title}</strong>{item.text&&<span>{item.text}</span>}</li>)}</ol></section>;
  if(block.type==="citation"||block.type==="sources")return <section className="aurora-visual-sources"><h4>{block.title||"Sources"}</h4>{block.sources.map((s,i)=><a key={s.url+i} href={s.url} target="_blank" rel="noopener noreferrer"><span><strong>{s.title}</strong>{s.publisher&&<small>{s.publisher}</small>}</span><ArrowUpRight size={14}/></a>)}</section>;
  if(block.type==="expandable")return <details className="aurora-visual-expandable"><summary>{block.label}</summary><p>{block.content}</p></details>;
  if(block.type==="text"||block.type==="heading")return block.type==="heading"?<h4>{block.text}</h4>:<p>{block.text}</p>;
  return <section className={"aurora-visual-card aurora-visual-card-"+block.type}><h4>{block.title}</h4>{block.description&&<p>{block.description}</p>}{block.items?.map((item,i)=><article key={i}><strong>{item.title}</strong>{item.text&&<p>{item.text}</p>}{item.detail&&<small>{item.detail}</small>}</article>)}{block.link&&<a href={block.link} target="_blank" rel="noopener noreferrer">{block.linkLabel} <ArrowUpRight size={13}/></a>}</section>;
}
