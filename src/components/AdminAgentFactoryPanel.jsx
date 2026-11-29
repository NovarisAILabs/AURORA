import { useCallback, useEffect, useState } from "react";
import { Activity, CheckCircle2, Clock3, Layers3, Plus, RefreshCw, ShieldCheck, Sparkles, UploadCloud, XCircle } from "lucide-react";
import { auroraApiUrl } from "../lib/aurora-native";

const panel={border:"1px solid rgba(255,255,255,.12)",borderRadius:18,padding:16,background:"rgba(255,255,255,.04)"};
const field={width:"100%",boxSizing:"border-box",border:"1px solid rgba(255,255,255,.14)",borderRadius:11,padding:"11px 12px",background:"rgba(0,0,0,.18)",color:"inherit"};
const muted={color:"var(--muted,#9eabc0)",fontSize:12,lineHeight:1.55};
const button={border:0,borderRadius:10,padding:"9px 12px",color:"#fff",background:"linear-gradient(120deg,#36bddb,#8173e8)",fontWeight:700,cursor:"pointer"};
export default function AdminAgentFactoryPanel({accessToken=""}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [draft,setDraft]=useState({id:"",name:"",role:"research",description:""}),[draftEdits,setDraftEdits]=useState({}),[improveGoals,setImproveGoals]=useState({});
 const call=useCallback(async(action,extra={})=>{
  const response=await fetch(auroraApiUrl("/api/admin/agent-factory"),{method:action==="overview"?"GET":"POST",headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},...(action==="overview"?{}:{body:JSON.stringify({action,...extra})}),cache:"no-store"});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||"Agent Factory request failed.");
  return result;
 },[accessToken]);
 const load=useCallback(async()=>{setBusy(true);setError("");try{setData(await call("overview"));}catch(e){setError(e.message||"Could not load Agent Factory.");}finally{setBusy(false);}},[call]);
 useEffect(()=>{load();},[load]);
 async function run(action,extra={},success="Factory updated."){
  setBusy(true);setError("");setNotice("");
  try{const result=await call(action,extra);setNotice(success);await load();return result;}
  catch(e){setError(e.message||"Factory action failed.");}
  finally{setBusy(false);}
 }
 async function create(event){event.preventDefault();const result=await run("create_draft",draft,"New server-side agent draft created and evaluated.");if(result)setDraft({id:"",name:"",role:"research",description:""});}
 async function generate(){const idea=draft.description||draft.name;const result=await run("generate_draft",{idea},"AI-generated agent draft created on the server. Review it before approval.");if(result?.draft)setDraft({id:result.draft.id,name:result.draft.name,role:result.draft.role,description:result.draft.description});}
 return <section className="admin-panel" style={{marginTop:16}}>
  <div className="admin-panel-head"><div><span className="admin-section-kicker">05 / PRIVATE SERVER INTELLIGENCE</span><h2><Sparkles size={19}/> Adaptive Agent Factory</h2><p>Server-owned agent creation, quality reviews, release approvals and retirement. This control surface is visible only after administrator verification.</p></div><button className="admin-refresh-button" type="button" disabled={busy} onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  <div className="admin-metric-grid">
   <div className="admin-metric-card"><span>ACTIVE PUBLISHED</span><strong>{data?.stats?.published??"—"}</strong><div className="admin-metric-foot">Available for catalogue</div></div>
   <div className="admin-metric-card"><span>WAITING FOR REVIEW</span><strong>{data?.stats?.drafts??"—"}</strong><div className="admin-metric-foot">Not visible to users</div></div>
   <div className="admin-metric-card"><span>OUTCOME SIGNALS</span><strong>{data?.stats?.signals??"—"}</strong><div className="admin-metric-foot">Aggregated quality data</div></div>
  </div>
  {error&&<div role="alert" className="admin-error-panel" style={{padding:12,borderRadius:12,marginTop:12}}>{error}</div>}
  {notice&&<div role="status" style={{padding:12,borderRadius:12,marginTop:12,background:"rgba(60,190,140,.10)"}}>{notice}</div>}
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:12,marginTop:14}}>
   <div style={panel}><strong><Plus size={15}/> Create server agent</strong><p style={muted}>Creates a draft on Cloudflare. No permissions or code execution are granted.</p>
    <form onSubmit={create} style={{display:"grid",gap:8}}>
     <input required value={draft.id} onChange={e=>setDraft(v=>({...v,id:e.target.value.toLowerCase()}))} placeholder="agent_id" style={field}/>
     <input required maxLength={80} value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))} placeholder="Agent name" style={field}/>
     <select value={draft.role} onChange={e=>setDraft(v=>({...v,role:e.target.value}))} style={field}>{["research","productivity","writing","learning","security","planning","general","development","browser","device","memory","knowledge","automation"].map(x=><option key={x}>{x}</option>)}</select>
     <textarea required minLength={40} maxLength={500} rows={3} value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))} placeholder="Describe its bounded responsibility (at least 40 characters)." style={field}/>
     <button type="button" disabled={busy||String(draft.description||draft.name).trim().length<20} style={{...button,background:"rgba(90,110,210,.35)"}} onClick={generate}><Sparkles size={14}/> Generate with AI</button>
     <button type="submit" disabled={busy} style={button}><Plus size={14}/> Create and evaluate manually</button>
    </form>
   </div>
   <div style={panel}><strong><Activity size={15}/> Daily discovery</strong><p style={muted}>Runs the server-side review against privacy-safe outcome categories. Repeated quality problems can create draft proposals; nothing is published automatically.</p>
    <button type="button" disabled={busy} style={button} onClick={()=>run("daily_review",{},"Daily review completed. Any new proposals remain unpublished.")}><Clock3 size={14}/> Run daily review now</button>
    <p style={{...muted,marginTop:10}}>Scheduled run: daily at 03:00 UTC. Last run: {data?.lastDailyRun?new Date(data.lastDailyRun).toLocaleString():"Not run yet"}.</p>
   </div>
  </div>
  <div style={{...panel,marginTop:12}}><strong>Drafts awaiting release</strong>
   {(data?.drafts||[]).filter(x=>x.status==="draft").length===0?<p style={muted}>No pending drafts.</p>:(data.drafts.filter(x=>x.status==="draft").map(item=><div key={item.id} style={{borderTop:"1px solid rgba(255,255,255,.1)",padding:"12px 0"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong>{item.name}</strong><small style={muted}>{item.id} · v{item.version} · {item.source}</small></div><p style={muted}>{item.description}</p><textarea rows={3} maxLength={500} value={draftEdits[item.id]??item.description} onChange={e=>setDraftEdits(v=>({...v,[item.id]:e.target.value}))} style={{...field,marginTop:6}} aria-label={"Improve "+item.name+" responsibility"}/><button type="button" disabled={busy||(draftEdits[item.id]??item.description).trim().length<40} style={{...button,marginTop:7}} onClick={()=>run("revise_draft",{id:item.id,description:draftEdits[item.id]??item.description},"Agent instructions updated and re-evaluated.")}>Save manual improvement</button><div style={{display:"flex",gap:8,marginTop:8,flexWrap:"wrap"}}><input value={improveGoals[item.id]||""} onChange={e=>setImproveGoals(v=>({...v,[item.id]:e.target.value}))} placeholder="What should AI improve?" style={{...field,flex:"1 1 190px"}}/><button type="button" disabled={busy} style={{...button,background:"rgba(90,110,210,.35)"}} onClick={()=>run("improve_draft",{id:item.id,goal:improveGoals[item.id]||"Improve clarity, reliability and usefulness."},"AI improved this draft and ran the quality checks again.")}><Sparkles size={14}/> AI improve</button></div>
    <div style={{...muted,marginTop:8}}>Evaluation: {item.evaluation?.score??0}% · {(item.evaluation?.checks||[]).filter(x=>x.passed).length}/{(item.evaluation?.checks||[]).length} checks passed</div>
    {(item.evaluation?.checks||[]).map(x=><div key={x.id} style={muted}>{x.passed?"✓":"×"} {x.detail}</div>)}
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:9}}><button disabled={busy} style={button} onClick={()=>run("evaluate",{id:item.id},"Agent draft evaluated again.")}><ShieldCheck size={14}/> Re-evaluate</button><button disabled={busy||!item.evaluation?.passed} style={{...button,opacity:item.evaluation?.passed?1:.45}} onClick={()=>run("publish",{id:item.id,approved:true},"Agent approved and published to the public catalogue.")}><UploadCloud size={14}/> Approve & publish</button></div>
   </div>))}
  </div>
  <div style={{...panel,marginTop:12}}><strong>Published agent catalogue</strong>
   {(data?.published||[]).length===0?<p style={muted}>No factory-created agents have been published.</p>:(data.published.map(item=><div key={item.id} style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center",borderTop:"1px solid rgba(255,255,255,.1)",padding:"11px 0"}}><div><strong>{item.name}</strong><p style={muted}>{item.role} · v{item.version} · Published {new Date(item.publishedAt).toLocaleDateString()}</p></div><button type="button" disabled={busy} onClick={()=>{if(window.confirm("Retire this agent from the public catalogue?"))run("retire",{id:item.id,approved:true},"Agent retired from the public catalogue.");}} style={{...button,background:"rgba(190,80,90,.25)"}}><XCircle size={14}/> Retire</button></div>))}
  </div>
  <div style={{...panel,marginTop:12}}><strong>Daily review history</strong>{(data?.reviews||[]).slice(0,8).map(review=><div key={review.id} style={{borderTop:"1px solid rgba(255,255,255,.1)",padding:"10px 0"}}><small style={muted}>{new Date(review.at).toLocaleString()} · {review.signalsReviewed} signals reviewed</small>{review.suggestions?.length?review.suggestions.map((item,i)=><p key={i} style={muted}>{item.category}: {item.recommendation}</p>):<p style={muted}>No repeated failure pattern met the proposal threshold.</p>}</div>)}</div>
  <div style={{...panel,marginTop:12}}><strong>Administrator audit trail</strong>{(data?.audit||[]).length===0?<p style={muted}>No factory actions recorded yet.</p>:(data.audit.map(item=><div key={item.id} style={{borderTop:"1px solid rgba(255,255,255,.1)",padding:"9px 0"}}><div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong>{String(item.action||"Factory event").replaceAll("_"," ")}</strong><small style={muted}>{new Date(item.at).toLocaleString()}</small></div><p style={muted}>{item.actor||"System"} · {item.detail?.id||item.detail?.suggestions||""}</p></div>))}</div>
  <p style={{...muted,marginTop:12}}><ShieldCheck size={14}/> Every request is re-authorised on the server. Drafts and signals are stored in Cloudflare Durable Object storage. Publishing and retirement require administrator approval; scheduled reviews cannot publish.</p>
 </section>;
}
