import { useMemo, useState } from "react";
import { Activity, CheckCircle2, CircleAlert, Link2, Plug, RefreshCw, ShieldCheck, Unplug, Wifi, WifiOff } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime";

const shell = { display:"grid", gap:10 };
const card = { display:"grid", gap:7, padding:"11px 12px", border:"1px solid rgba(255,255,255,.11)", borderRadius:13, background:"rgba(255,255,255,.045)" };
const action = { display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6, padding:"7px 10px", borderRadius:9, border:"1px solid rgba(255,255,255,.15)", background:"rgba(255,255,255,.07)", color:"inherit", fontSize:11, cursor:"pointer" };
const labels = {
  mcp:"MCP servers", rest:"REST APIs", oauth:"OAuth & official SDKs",
  webhook:"Webhooks & events", browser:"Controlled browser sessions",
  android:"Android native bridges", local:"Local execution bridges",
  realtime:"WebSocket & realtime"
};
export default function IntegrationDirectory({ query = "" }) {
  const [, setRevision] = useState(0);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const refresh = () => setRevision(value => value + 1);
  const engine = auroraRuntime.integrations;
  const transports = useMemo(() => engine.transports(), [engine]);
  const connections = useMemo(() => engine.list(), [engine, busy]);
  const status = engine.status();
  const filtered = transports.filter(item => (labels[item.id] + " " + item.label + " " + item.id).toLowerCase().includes(String(query).toLowerCase()));
  async function verify(item) {
    setBusy(item.id); setMessage("");
    try {
      const result = await engine.testConnection(item);
      setMessage(result.reachable ? item.name + " passed its adapter handshake." : item.name + ": " + (result.reason || result.detail || result.status));
    } catch (error) { setMessage(error?.message || "Connection check failed."); }
    finally { setBusy(""); refresh(); }
  }
  async function disconnect(item) {
    setBusy(item.id); setMessage("");
    try {
      await engine.disconnect(item.id);
      setMessage(item.name + " was disconnected.");
    } catch (error) { setMessage(error?.message || "Could not revoke this connection."); }
    finally { setBusy(""); refresh(); }
  }
  return <section style={shell} aria-label="Integration directory">
    <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
      <div><div style={{display:"flex",alignItems:"center",gap:7,fontSize:12,fontWeight:800}}><Link2 size={15}/> Universal integrations</div><p style={{margin:"4px 0 0",fontSize:10,color:"#a8b8cb"}}>Connect software and devices through one permission layer.</p></div>
      <button type="button" style={action} onClick={refresh} aria-label="Refresh integration status"><RefreshCw size={13}/></button>
    </header>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:7}}>
      {[["Connections",status.total],["Connected",status.connected],["Adapters",status.adapters]].map(([label,value])=><div key={label} style={{...card,padding:9}}><strong style={{fontSize:17}}>{value}</strong><small style={{fontSize:9,color:"#a8b8cb"}}>{label}</small></div>)}
    </div>
    {message && <div role="status" style={{padding:9,borderRadius:10,background:"rgba(91,178,220,.12)",fontSize:11}}>{message}</div>}
    <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11,fontWeight:800}}><Activity size={14}/> Your connections</div>
    {connections.length ? connections.map(item=><article key={item.id} style={card}>
      <div style={{display:"flex",alignItems:"center",gap:8}}>
        <CheckCircle2 size={17} color="#78e2b0"/>
        <div style={{minWidth:0,flex:1}}><strong style={{fontSize:12}}>{item.name}</strong><small style={{display:"block",fontSize:10,color:"#a8b8cb"}}>{labels[item.transport] || item.transport} · {item.accountLabel || "Authorized account"}</small></div>
        <span style={{fontSize:9,color:"#78e2b0",fontWeight:800}}>CONNECTED</span>
      </div>
      <small style={{fontSize:10,color:"#a8b8cb"}}>{item.scopes.length} approved scopes · {item.capabilities.length} capabilities</small>
      <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
        <button type="button" style={action} disabled={Boolean(busy)} onClick={()=>verify(item)}>{busy===item.id?<RefreshCw size={12}/> : <Wifi size={12}/>} Test connection</button>
        <button type="button" style={action} disabled={Boolean(busy)} onClick={()=>disconnect(item)}><Unplug size={12}/> Disconnect</button>
      </div>
    </article>) : <div style={{...card,display:"flex",alignItems:"center",gap:9}}><WifiOff size={17} color="#a8b8cb"/><span style={{fontSize:11,color:"#a8b8cb"}}>No integrations are connected yet. Choose a connection type below to see what AURORA supports.</span></div>}
    <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11,fontWeight:800,marginTop:3}}><Plug size={14}/> Connection methods</div>
    {filtered.map(item=><article key={item.id} style={card}>
      <div style={{display:"flex",alignItems:"center",gap:8}}>
        <span style={{width:30,height:30,borderRadius:9,display:"grid",placeItems:"center",background:"rgba(94,170,235,.13)"}}><Link2 size={15}/></span>
        <div style={{minWidth:0,flex:1}}><strong style={{fontSize:11}}>{labels[item.id] || item.label}</strong><small style={{display:"block",fontSize:9,color:"#a8b8cb"}}>{item.remote ? "Remote connection" : "Device / local connection"}</small></div>
        <span style={{fontSize:9,color:"#e9c48b",fontWeight:800}}>ADAPTER REQUIRED</span>
      </div>
      <small style={{fontSize:10,color:"#a8b8cb",lineHeight:1.45}}>{item.id==="mcp"?"Connect trusted MCP servers and expose approved tools.":item.id==="rest"?"Connect documented APIs using scoped, server-side credentials.":item.id==="oauth"?"Authorize official services and SDKs with least-privilege OAuth scopes.":item.id==="webhook"?"Receive and send verified events through signed webhook endpoints.":item.id==="browser"?"Use isolated browser sessions with explicit site and action permissions.":item.id==="android"?"Bridge Android intents and supported device APIs after system permission.":item.id==="local"?"Connect a separately installed, scoped local runner for approved tasks.":"Stream live events through authenticated realtime channels."}</small>
    </article>)}
    <div style={{display:"flex",gap:7,alignItems:"flex-start",padding:"9px 10px",borderRadius:11,background:"rgba(255,255,255,.04)",fontSize:10,color:"#a8b8cb",lineHeight:1.5}}><ShieldCheck size={14} style={{flex:"0 0 auto",marginTop:1}}/> A method appearing here does not mean a service is already connected. A trusted adapter, a real handshake and your approval are required. Credentials are not stored in this directory.</div>
  </section>;
}
