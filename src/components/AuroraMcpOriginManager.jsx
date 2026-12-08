import React, { useEffect, useState } from "react";
import { Check, ExternalLink, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { auroraApiUrl } from "../lib/aurora-native";
import { AuroraMcpAppCard } from "./AuroraGenerativeUI.jsx";
import { approveAuroraMcpOrigin, getApprovedAuroraMcpOrigins, revokeAuroraMcpOrigin } from "../core/aurora-mcp-app-origins.js";

export default function AuroraMcpOriginManager({ accessToken = "" }) {
  const [approved, setApproved] = useState(() => getApprovedAuroraMcpOrigins());
  const [candidates, setCandidates] = useState([]);
  const [apps, setApps] = useState([]);
  const [appsBusy, setAppsBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Origins are discovered from connected MCP server UI metadata. Nothing is approved automatically.");
  useEffect(() => {
    const refresh = () => setApproved(getApprovedAuroraMcpOrigins());
    window.addEventListener("aurora-mcp-origins-updated", refresh);
    return () => window.removeEventListener("aurora-mcp-origins-updated", refresh);
  }, []);
  async function discover() {
    setBusy(true); setMessage("Checking connected MCP servers for declared app UI origins…");
    try {
      const response = await fetch(auroraApiUrl("/api/mcp/app-origins"), { headers: accessToken ? { Authorization: "Bearer " + accessToken } : {}, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Origin discovery failed.");
      setCandidates(Array.isArray(data.candidates) ? data.candidates : []);
      setMessage(data.candidates?.length
        ? "Review each origin before approving it. Discovery does not grant permission."
        : "No HTTPS app origins were declared by the currently configured MCP servers. That is okay—most research-only servers do not publish app interfaces.");
    } catch (error) { setMessage(error.message || "Could not discover app origins."); }
    finally { setBusy(false); }
  }
  async function discoverApps() {
    setAppsBusy(true); setMessage("Discovering MCP Apps declared by connected servers…");
    try {
      const response = await fetch(auroraApiUrl("/api/mcp/apps"), { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "MCP App discovery failed.");
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setMessage(data.apps?.length ? "MCP Apps discovered. Each app still requires its own device approval before loading." : "No MCP Apps are currently declared by connected servers.");
    } catch (error) { setMessage(error.message || "MCP App discovery failed."); }
    finally { setAppsBusy(false); }
  }
  return <section className="aurora-mcp-origin-manager" style={{ display:"grid",gap:10,padding:12,border:"1px solid rgba(110,190,255,.2)",borderRadius:14,background:"rgba(17,39,61,.28)" }}>
    <div style={{display:"flex",alignItems:"center",gap:8}}><ShieldCheck size={17}/><strong style={{fontSize:13}}>MCP app origin approvals</strong></div>
    <p style={{margin:0,fontSize:11,lineHeight:1.5,color:"#9fb7ca"}}>{message}</p>
    <button type="button" className="setting-row" disabled={busy || !accessToken} onClick={discover} style={{justifyContent:"center",minHeight:38}}>{busy?<span className="mini-loader"/>:<RefreshCw size={14}/>} {accessToken ? "Discover app origins" : "Sign in to discover app origins"}</button>
    <button type="button" className="setting-row" disabled={appsBusy || !accessToken} onClick={discoverApps} style={{justifyContent:"center",minHeight:38}}>{appsBusy?<span className="mini-loader"/>:<RefreshCw size={14}/>} Discover MCP Apps</button>
    {apps.map(app => <div key={app.serverId + "::" + app.resourceUri} style={{display:"grid",gap:6,padding:"10px 0",borderTop:"1px solid rgba(150,190,220,.12)"}}>
      <small style={{color:"#9fb7ca"}}>{app.serverLabel} · {app.toolName}</small>
      <AuroraMcpAppCard data={app} accessToken={accessToken}/>
    </div>)}
    {candidates.map(item => <div key={item.origin} style={{display:"grid",gap:5,padding:"9px 0",borderTop:"1px solid rgba(150,190,220,.12)"}}>
      <strong style={{fontSize:12,overflowWrap:"anywhere"}}>{item.origin}</strong>
      <small style={{color:"#9fb7ca"}}>{item.title || item.serverLabel} · {item.evidence}</small>
      <small style={{color:"#829bb2"}}>Source: {(item.sources || [item.serverLabel]).join(", ")}</small>
      {approved.includes(item.origin) ? <span style={{fontSize:11,color:"#8ed8ae"}}><Check size={13} style={{verticalAlign:"middle"}}/> Approved on this device</span> : <button type="button" className="setting-row" onClick={()=>{setApproved(approveAuroraMcpOrigin(item.origin));setMessage("Origin approved on this device. It can now be used by matching MCP app cards.");}} style={{justifyContent:"center",minHeight:34}}>Approve this origin</button>}
    </div>)}
    {approved.length>0 && <div style={{display:"grid",gap:6,borderTop:"1px solid rgba(150,190,220,.12)",paddingTop:9}}>
      <strong style={{fontSize:12}}>Approved origins ({approved.length})</strong>
      {approved.map(origin=><div key={origin} style={{display:"flex",alignItems:"center",gap:8}}>
        <span style={{fontSize:11,flex:1,overflowWrap:"anywhere"}}>{origin}</span>
        <button type="button" aria-label={"Revoke "+origin} className="icon-button" onClick={()=>{setApproved(revokeAuroraMcpOrigin(origin));setMessage("Origin permission revoked.");}}><Trash2 size={14}/></button>
      </div>)}
    </div>}
    <small style={{color:"#829bb2",fontSize:10,lineHeight:1.45}}>Approvals are stored only in this browser/device. Revoke an origin any time. A discovered origin is not proof that the provider is trustworthy; approve only providers you recognize.</small>
  </section>;
}
