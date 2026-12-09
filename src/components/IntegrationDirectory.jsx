import { useEffect, useMemo, useState } from "react";
import { Activity, CheckCircle2, Link2, Plug, RefreshCw, ShieldCheck, Unplug, Wifi, WifiOff, ExternalLink, Github, CalendarDays, HardDrive, Folder, Database, Globe } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime";

const shell = { display:"grid", gap:10 };
const card = { display:"grid", gap:7, padding:"11px 12px", border:"1px solid rgba(255,255,255,.11)", borderRadius:13, background:"rgba(255,255,255,.045)" };
const action = { display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6, padding:"7px 10px", borderRadius:9, border:"1px solid rgba(255,255,255,.15)", background:"rgba(255,255,255,.07)", color:"inherit", fontSize:11, cursor:"pointer", textDecoration:"none" };
const labels = { mcp:"MCP servers", rest:"REST APIs", oauth:"OAuth & official SDKs", webhook:"Webhooks & events", browser:"Controlled browser sessions", android:"Android native bridges", local:"Local execution bridges", realtime:"WebSocket & realtime" };

const providers = [
  { id:"github", name:"GitHub", group:"Development", detail:"Repositories, issues, pull requests and code workflows.", mode:"Personal account", Icon:Github, url:"https://github.com/settings/apps", action:"GitHub app settings", note:"Each user authorizes their own GitHub account. The initial authorization requests identity-only access; repository permissions are not silently requested." },
  { id:"google-drive", name:"Google Drive", group:"Files & productivity", detail:"Search and work with files and documents you approve.", mode:"Personal account", Icon:HardDrive, url:"https://console.cloud.google.com/apis/library/drive.googleapis.com", action:"Google Drive API setup", note:"Each user authorizes their own Google account. The platform owner first configures Google OAuth and enables the Drive integration." },
  { id:"google-calendar", name:"Google Calendar", group:"Productivity", detail:"Read calendars and manage events with your permission.", mode:"Personal account", Icon:CalendarDays, url:"https://console.cloud.google.com/apis/library/calendar-json.googleapis.com", action:"Google Calendar API setup", note:"Each user authorizes their own Google account. Calendar scopes and write actions will be separately permission-gated." },
  { id:"filesystem", name:"Filesystem", group:"Files & devices", detail:"Access only folders a user explicitly selects.", mode:"Per-device permission", Icon:Folder, url:"", action:"Local bridge required", note:"No general public URL exists. AURORA needs a trusted device/local bridge and folder picker; it must never receive unrestricted filesystem access." },
  { id:"playwright", name:"Playwright", group:"Browser automation", detail:"Run isolated browser tasks with site and action permissions.", mode:"Platform-managed", Icon:Globe, url:"https://playwright.dev/mcp/installation", action:"Playwright setup guide", note:"The platform operator installs and hosts the browser runtime. Individual users should not need to install Playwright." },
  { id:"postgresql", name:"PostgreSQL", group:"Databases", detail:"Connect approved application data stores using restricted roles.", mode:"Platform-managed", Icon:Database, url:"https://www.postgresql.org/docs/current/", action:"PostgreSQL documentation", note:"This is infrastructure, not a personal account connection. Configure a dedicated least-privilege database role server-side; never expose database credentials in the browser." }
];

export default function IntegrationDirectory({ query = "" }) {
  const [, setRevision] = useState(0);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [providerConnections, setProviderConnections] = useState([]);
  const [expanded, setExpanded] = useState("");
  async function loadProviderConnections() {
    const token = await auroraRuntime.getSupabaseAccessToken();
    if (!token) { setProviderConnections([]); return; }
    try {
      const response = await fetch("/api/integrations/connections", { headers: { Authorization: "Bearer " + token } });
      if (!response.ok) { setProviderConnections([]); return; }
      const data = await response.json(); setProviderConnections(Array.isArray(data.connections) ? data.connections : []);
    } catch { setProviderConnections([]); }
  }
  const refresh = () => { setRevision(value => value + 1); loadProviderConnections(); };
  useEffect(() => { loadProviderConnections(); }, []);
  async function connectProvider(provider) {
    setBusy(provider); setMessage("");
    try {
      const token = await auroraRuntime.getSupabaseAccessToken();
      if (!token) throw new Error("Sign in to AURORA before connecting this account.");
      const response = await fetch("/api/integrations/oauth/start", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ provider }) });
      const data = await response.json();
      if (!response.ok || !data.authorizeUrl) throw new Error(data.error || "Authorization is not configured yet.");
      window.location.assign(data.authorizeUrl);
    } catch (error) { setMessage(error?.message || "Could not start authorization."); setBusy(""); }
  }
  async function disconnectProvider(provider) {
    setBusy(provider); setMessage("");
    try {
      const token = await auroraRuntime.getSupabaseAccessToken();
      if (!token) throw new Error("Sign in to AURORA before disconnecting this account.");
      const response = await fetch("/api/integrations/connections/" + provider, { method: "DELETE", headers: { Authorization: "Bearer " + token } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not disconnect this account.");
      setMessage("The " + (provider === "google" ? "Google" : "GitHub") + " account was disconnected and its authorization revoked.");
      await loadProviderConnections();
    } catch (error) { setMessage(error?.message || "Could not disconnect account."); }
    finally { setBusy(""); }
  }
  const engine = auroraRuntime.integrations;
  const transports = useMemo(() => engine.transports(), [engine]);
  const connections = useMemo(() => engine.list(), [engine, busy]);
  const status = engine.status();
  const filtered = transports.filter(item => ((labels[item.id] || item.label) + " " + item.label + " " + item.id).toLowerCase().includes(String(query).toLowerCase()));
  const visibleProviders = providers.filter(item => (item.name + " " + item.group + " " + item.detail).toLowerCase().includes(String(query).toLowerCase()));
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
    try { await engine.disconnect(item.id); setMessage(item.name + " was disconnected."); }
    catch (error) { setMessage(error?.message || "Could not revoke this connection."); }
    finally { setBusy(""); refresh(); }
  }
  return <section style={shell} aria-label="Integration directory">
    <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
      <div><div style={{display:"flex",alignItems:"center",gap:7,fontSize:12,fontWeight:800}}><Link2 size={15}/> Connected apps</div><p style={{margin:"4px 0 0",fontSize:10,color:"#a8b8cb"}}>Discover services, review permissions and manage your connections.</p></div>
      <button type="button" style={action} onClick={refresh} aria-label="Refresh integration status"><RefreshCw size={13}/></button>
    </header>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:7}}>
      {[[ "Connections",status.total ],[ "Connected",status.connected ],[ "Adapters",status.adapters ]].map(([label,value])=><div key={label} style={{...card,padding:9}}><strong style={{fontSize:17}}>{value}</strong><small style={{fontSize:9,color:"#a8b8cb"}}>{label}</small></div>)}
    </div>
    {message && <div role="status" style={{padding:9,borderRadius:10,background:"rgba(91,178,220,.12)",fontSize:11}}>{message}</div>}
    <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11,fontWeight:800}}><Plug size={14}/> Available apps</div>
    {visibleProviders.map(item => {
      const connected = connections.find(connection => connection.id === item.id && connection.status === "connected");
      const providerKey = item.id.startsWith("google-") ? "google" : item.id;
      const providerConnection = providerConnections.find(connection => connection.provider === providerKey);
      const isExpanded = expanded === item.id;
      return <article key={item.id} style={card}>
        <div style={{display:"flex",alignItems:"center",gap:9}}>
          <span style={{width:34,height:34,borderRadius:10,display:"grid",placeItems:"center",background:"rgba(94,170,235,.13)"}}><item.Icon size={18}/></span>
          <div style={{minWidth:0,flex:1}}><strong style={{fontSize:12}}>{item.name}</strong><small style={{display:"block",fontSize:10,color:"#a8b8cb"}}>{item.group} · {item.mode}</small></div>
          <span style={{fontSize:9,color:connected?"#78e2b0":"#e9c48b",fontWeight:800}}>{(connected || providerConnection)?"CONNECTED":item.id==="github"?"READY TO CONNECT":"SETUP REQUIRED"}</span>
        </div>
        <small style={{fontSize:10,color:"#a8b8cb",lineHeight:1.45}}>{item.detail}</small>
        {(connected || providerConnection) && <small style={{fontSize:10,color:"#78e2b0"}}>Authorized as {(providerConnection?.account_label || connected?.accountLabel) || "your account"}</small>}
        <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
          <button type="button" style={action} aria-expanded={isExpanded} onClick={()=>setExpanded(isExpanded?"":item.id)}>{isExpanded?"Hide details":"How setup works"}</button>
          {["github", "google-drive", "google-calendar"].includes(item.id) && (providerConnection ? <button type="button" style={action} disabled={Boolean(busy)} onClick={()=>disconnectProvider(providerKey)}>{busy === providerKey ? "Working…" : "Disconnect " + (providerKey === "google" ? "Google" : "GitHub")}</button> : <button type="button" style={action} disabled={Boolean(busy)} onClick={()=>connectProvider(providerKey)}>{busy === providerKey ? "Preparing…" : "Connect " + (providerKey === "google" ? "Google" : "GitHub")}</button>)}
          {item.url && <a style={action} href={item.url} target="_blank" rel="noopener noreferrer">{item.action} <ExternalLink size={11}/></a>}
        </div>
        {isExpanded && <div style={{padding:9,borderRadius:10,background:"rgba(255,255,255,.045)",fontSize:10,lineHeight:1.55,color:"#c7d5e5"}}>{item.note}</div>}
      </article>;
    })}
    <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11,fontWeight:800,marginTop:3}}><CheckCircle2 size={14}/> Your active connections</div>
    {connections.length ? connections.map(item=><article key={item.id} style={card}>
      <div style={{display:"flex",alignItems:"center",gap:8}}><CheckCircle2 size={17} color="#78e2b0"/><div style={{minWidth:0,flex:1}}><strong style={{fontSize:12}}>{item.name}</strong><small style={{display:"block",fontSize:10,color:"#a8b8cb"}}>{labels[item.transport] || item.transport} · {item.accountLabel || "Authorized account"}</small></div><span style={{fontSize:9,color:"#78e2b0",fontWeight:800}}>CONNECTED</span></div>
      <small style={{fontSize:10,color:"#a8b8cb"}}>{item.scopes.length} approved scopes · {item.capabilities.length} capabilities</small>
      <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
        <button type="button" style={action} disabled={Boolean(busy)} onClick={()=>verify(item)}>{busy===item.id?<RefreshCw size={12}/>:<Wifi size={12}/>} Test connection</button>
        <button type="button" style={action} disabled={Boolean(busy)} onClick={()=>disconnect(item)}><Unplug size={12}/> Disconnect</button>
      </div>
    </article>) : <div style={{...card,display:"flex",alignItems:"center",gap:9}}><WifiOff size={17} color="#a8b8cb"/><span style={{fontSize:11,color:"#a8b8cb"}}>No personal app connections are active yet. Setup links above do not authorize AURORA by themselves.</span></div>}
    <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11,fontWeight:800,marginTop:3}}><Activity size={14}/> Advanced connection methods</div>
    {filtered.map(item=><article key={item.id} style={card}>
      <div style={{display:"flex",alignItems:"center",gap:8}}><span style={{width:30,height:30,borderRadius:9,display:"grid",placeItems:"center",background:"rgba(94,170,235,.13)"}}><Link2 size={15}/></span><div style={{minWidth:0,flex:1}}><strong style={{fontSize:11}}>{labels[item.id] || item.label}</strong><small style={{display:"block",fontSize:9,color:"#a8b8cb"}}>{item.remote?"Remote connection":"Device / local connection"}</small></div><span style={{fontSize:9,color:"#e9c48b",fontWeight:800}}>ADAPTER REQUIRED</span></div>
      <small style={{fontSize:10,color:"#a8b8cb",lineHeight:1.45}}>{item.id==="mcp"?"Connect trusted MCP servers and expose approved tools.":item.id==="rest"?"Connect documented APIs using scoped, server-side credentials.":item.id==="oauth"?"Authorize official services and SDKs with least-privilege OAuth scopes.":item.id==="webhook"?"Receive and send verified events through signed webhook endpoints.":item.id==="browser"?"Use isolated browser sessions with explicit site and action permissions.":item.id==="android"?"Bridge Android intents and supported device APIs after system permission.":item.id==="local"?"Connect a separately installed, scoped local runner for approved tasks.":"Stream live events through authenticated realtime channels."}</small>
    </article>)}
    <div style={{display:"flex",gap:7,alignItems:"flex-start",padding:"9px 10px",borderRadius:11,background:"rgba(255,255,255,.04)",fontSize:10,color:"#a8b8cb",lineHeight:1.5}}><ShieldCheck size={14} style={{flex:"0 0 auto",marginTop:1}}/> A service is not connected just because it appears in this directory. A trusted adapter, successful authentication handshake and your approval are required. Credentials must stay in secure platform storage.</div>
  </section>;
}
