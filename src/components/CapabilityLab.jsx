import { useMemo, useState } from "react";
import { Activity, CheckCircle2, CircleAlert, FlaskConical, Search, ShieldCheck, Sparkles } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime";

const panel = { border:"1px solid rgba(255,255,255,.12)", borderRadius:16, padding:15, background:"rgba(255,255,255,.04)" };
const muted = { color:"var(--muted,#9eabc0)", fontSize:12, lineHeight:1.55 };
const button = { border:0, borderRadius:11, padding:"10px 13px", color:"#fff", background:"linear-gradient(120deg,#36bddb,#8173e8)", fontWeight:700, cursor:"pointer" };

export default function CapabilityLab() {
  const [request,setRequest] = useState("");
  const [result,setResult] = useState(null);
  const [report,setReport] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [refresh,setRefresh] = useState(0);
  const drafts = useMemo(() => auroraRuntime.capabilitySandbox.list(), [refresh,result,report]);
  async function discover(event) {
    event.preventDefault();
    if (!request.trim() || busy) return;
    setBusy(true); setError(""); setNotice(""); setReport(null);
    try {
      const prepared = await auroraRuntime.capabilityDiscovery.prepare(request.trim());
      setResult(prepared); setRefresh(value=>value+1);
      if (prepared.status === "sandbox_draft_created") setNotice("A sandbox-only capability blueprint was generated. It contains no executable code.");
      else if (prepared.status === "approval_required") setNotice("This request is sensitive. Review its scope before creating a capability proposal.");
      else setNotice("AURORA found existing capability candidates or determined that no new capability is needed.");
    } catch (err) { setError(err?.message || "Capability discovery failed."); }
    finally { setBusy(false); }
  }
  async function testDraft(id) {
    setBusy(true); setError(""); setNotice(""); setReport(null);
    try { const value = await auroraRuntime.capabilitySandbox.runContractTests(id); setReport(value); setRefresh(v=>v+1); setNotice(value.passed ? "Contract checks passed. No actions were executed." : "The sandbox found missing adapters, unavailable capabilities or incomplete inputs."); }
    catch (err) { setError(err?.message || "Sandbox checks failed."); }
    finally { setBusy(false); }
  }
  function publishDraft(id) {
    try { const value=auroraRuntime.capabilitySandbox.publishToSandbox(id,{approved:true}); setNotice(value.title+" is published to the private sandbox catalogue only."); setRefresh(v=>v+1); }
    catch(err) { setError(err?.message || "Sandbox publication failed."); }
  }
  return <section style={{display:"grid",gap:12}}>
    <div style={panel}>
      <div style={{display:"flex",alignItems:"center",gap:9}}><Sparkles size={18}/><strong>Capability Discovery</strong></div>
      <p style={muted}>Describe what you want AURORA to do. It checks registered tools and agents first, then identifies gaps. Low- and medium-risk gaps can produce a sandbox-only blueprint automatically; high-risk requests require review.</p>
      <form onSubmit={discover} style={{display:"grid",gap:9}}>
        <textarea value={request} onChange={e=>setRequest(e.target.value)} maxLength={8000} rows={3} placeholder="Example: Build a mobile app with a live code preview…" style={{width:"100%",boxSizing:"border-box",resize:"vertical",border:"1px solid rgba(255,255,255,.14)",borderRadius:12,padding:12,background:"rgba(0,0,0,.18)",color:"inherit"}}/>
        <button type="submit" disabled={busy||!request.trim()} style={{...button,opacity:(busy||!request.trim())?0.45:1}}><Search size={15}/> {busy?"Checking…":"Analyse capability gap"}</button>
      </form>
    </div>
    {error&&<div role="alert" style={{...panel,borderColor:"rgba(255,110,110,.45)"}}>{error}</div>}
    {notice&&<div role="status" style={{...panel,borderColor:"rgba(80,210,160,.35)"}}>{notice}</div>}
    {result&&<div style={panel}>
      <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center"}}><strong>Discovery result</strong><span style={muted}>{result.analysis.risk} risk</span></div>
      <p style={muted}>Strategy: {result.analysis.strategy.replaceAll("_"," ")} · Coverage: {result.analysis.coverage.replaceAll("_"," ")}</p>
      {Object.values(result.analysis.existingResources||{}).some(items=>items.length>0)&&<div style={{marginTop:10}}><strong style={{fontSize:13}}>Other reusable resources</strong>{Object.entries(result.analysis.existingResources).map(([kind,items])=>items.map(item=><p key={kind+item.id} style={muted}>{kind}: {item.name} · {item.status}</p>))}</div>}
      {result.analysis.matches.length>0&&<div style={{display:"grid",gap:7,marginTop:10}}><strong style={{fontSize:13}}>Existing capability candidates</strong>{result.analysis.matches.map(item=><div key={item.id} style={{borderTop:"1px solid rgba(255,255,255,.08)",paddingTop:7}}><strong style={{fontSize:12}}>{item.label}</strong><p style={muted}>{item.id} · {item.risk} risk · score {item.score}</p></div>)}</div>}
      {result.analysis.missingIntegrations.length>0&&<div style={{marginTop:10}}><strong style={{fontSize:13}}>Missing integrations or adapters</strong>{result.analysis.missingIntegrations.map(item=><p key={item} style={muted}>• {item}</p>)}</div>}
      {result.draft&&<div style={{marginTop:12,padding:12,borderRadius:12,background:"rgba(120,110,230,.08)",border:"1px solid rgba(140,130,240,.22)"}}><strong>{result.draft.title}</strong><p style={muted}>{result.draft.summary}</p><span style={muted}>Sandbox draft · No code · No permissions · No network · Not production-published</span><div style={{marginTop:10}}><button type="button" onClick={()=>testDraft(result.draft.id)} disabled={busy} style={button}><FlaskConical size={15}/> Run contract checks</button></div></div>}
      {result.status==="approval_required"&&<p style={muted}>{result.note}</p>}
    </div>}
    {report&&<div style={panel}>
      <div style={{display:"flex",alignItems:"center",gap:8}}>{report.passed?<CheckCircle2 size={18}/>:<CircleAlert size={18}/>}<strong>Sandbox verification: {report.status}</strong></div>
      <p style={muted}>{report.note}</p>
      {report.checks.map(check=><div key={check.id} style={{display:"flex",justifyContent:"space-between",gap:8,borderTop:"1px solid rgba(255,255,255,.08)",padding:"8px 0"}}><span style={{fontSize:12}}>{check.capabilityId||check.id}<small style={{...muted,display:"block"}}>{check.detail}</small></span><span style={muted}>{check.passed?"Passed":check.status}</span></div>)}
      {report.passed&&<button type="button" onClick={()=>publishDraft(report.draftId)} style={{...button,marginTop:10}}><ShieldCheck size={15}/> Publish to sandbox catalogue</button>}
    </div>}
    <div style={panel}>
      <div style={{display:"flex",alignItems:"center",gap:8}}><Activity size={17}/><strong>Sandbox capability drafts</strong><span style={muted}>{drafts.length}</span></div>
      {drafts.length===0?<p style={muted}>No sandbox drafts yet. Capability gaps discovered in chat will appear here too.</p>:drafts.slice(0,12).map(item=><div key={item.id} style={{borderTop:"1px solid rgba(255,255,255,.08)",padding:"10px 0"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong style={{fontSize:13}}>{item.title}</strong><span style={muted}>{item.status.replaceAll("_"," ")}</span></div><p style={muted}>{item.gap}</p>{item.status==="sandbox_draft"||item.status==="sandbox_needs_work"?<button type="button" onClick={()=>testDraft(item.id)} disabled={busy} style={button}>Test draft</button>:null}</div>)}
    </div>
  </section>;
}
