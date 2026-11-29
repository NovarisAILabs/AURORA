import { useEffect, useMemo, useState } from "react";
import { auroraApiUrl } from "../lib/aurora-native";
import { Check, ChevronDown, Cpu, ExternalLink, LoaderCircle, RefreshCw, ShieldCheck, Sparkles, X } from "lucide-react";

const PROVIDER_META = {
  groq: { description: "Fast inference for everyday chat and supported image questions.", env: "GROQ_API_KEY" },
  openrouter: { description: "A model gateway with a broad catalogue. Availability depends on the selected model.", env: "OPENROUTER_API_KEY" },
  gemini: { description: "Google models for text, images, documents and supported media inputs.", env: "GEMINI_API_KEY" },
  openai: { description: "OpenAI models connected through the server-side API.", env: "OPENAI_API_KEY" },
  anthropic: { description: "Claude models for writing, reasoning and supported image inputs.", env: "ANTHROPIC_API_KEY" },
  xai: { description: "Grok models connected through the xAI API.", env: "XAI_API_KEY" }
};

const shell = { display: "grid", gap: 14, padding: 16, borderRadius: 20, border: "1px solid var(--border, rgba(255,255,255,.14))", background: "var(--panel, rgba(15,20,35,.96))", boxShadow: "0 18px 55px rgba(0,0,0,.24)", color: "var(--text, inherit)" };
const button = { border: "1px solid var(--border, rgba(255,255,255,.14))", background: "var(--surface, rgba(255,255,255,.045))", color: "inherit", borderRadius: 12, padding: "10px 12px", cursor: "pointer", textAlign: "left" };

export default function ProviderWorkspace({ selectedProvider = "auto", selectedModel = "", onSelect, onClose }) {
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("models");

  async function loadProviders() {
    setLoading(true); setError("");
    try {
      const response = await fetch(auroraApiUrl("/api/providers"), { method: "GET", headers: { Accept: "application/json" }, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.providers)) throw new Error(data.error || "Provider catalogue is unavailable.");
      setCatalog(data.providers);
    } catch (err) { setError(err?.message || "Could not load provider status."); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadProviders(); }, []);

  const selected = useMemo(() => catalog.find(item => item.id === selectedProvider), [catalog, selectedProvider]);
  const choose = (provider, model = "") => onSelect?.(provider, model);

  return <section className="aurora-provider-workspace" style={shell} aria-label="Models and provider workspaces">
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div><div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, letterSpacing: ".14em", opacity: .7, fontWeight: 800 }}><Cpu size={14}/> AURORA INTELLIGENCE</div><h2 style={{ margin: "6px 0 2px", fontSize: 20 }}>Models & workspaces</h2><p style={{ margin: 0, opacity: .68, fontSize: 12 }}>Choose an engine or let AURORA route each task.</p></div>
      <button type="button" onClick={onClose} aria-label="Close models" style={{ ...button, padding: 8 }}><X size={17}/></button>
    </header>
    <nav style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
      <button type="button" onClick={() => setActiveTab("models")} style={{ ...button, borderColor: activeTab === "models" ? "var(--accent, #9b8cff)" : undefined }}>Model selector</button>
      <button type="button" onClick={() => setActiveTab("workspaces")} style={{ ...button, borderColor: activeTab === "workspaces" ? "var(--accent, #9b8cff)" : undefined }}>Provider workspaces</button>
    </nav>
    {activeTab === "models" ? <>
      <button type="button" onClick={() => choose("auto", "")} style={{ ...button, display: "flex", alignItems: "center", gap: 10, borderColor: selectedProvider === "auto" ? "var(--accent, #9b8cff)" : undefined }}>
        <Sparkles size={19}/><span style={{ flex: 1 }}><strong style={{ display: "block", fontSize: 13 }}>AURORA Auto</strong><small style={{ opacity: .68 }}>Select a compatible connected model for each task</small></span>{selectedProvider === "auto" && <Check size={17}/>}
      </button>
      {loading ? <div style={{ display: "flex", alignItems: "center", gap: 9, padding: 12, opacity: .7 }}><LoaderCircle size={16}/> Checking configured providers…</div> : error ? <div style={{ display: "grid", gap: 8, padding: 12, borderRadius: 12, background: "rgba(255,170,70,.08)" }}><span>{error}</span><button type="button" style={button} onClick={loadProviders}><RefreshCw size={14}/> Retry</button></div> : catalog.map(provider => {
        const meta = PROVIDER_META[provider.id] || {};
        const active = selectedProvider === provider.id;
        return <div key={provider.id} style={{ ...button, display: "grid", gap: 9, borderColor: active ? "var(--accent, #9b8cff)" : undefined }}>
          <button type="button" onClick={() => choose(provider.id, provider.defaultModel || "")} style={{ display: "flex", alignItems: "center", gap: 10, padding: 0, border: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer" }}>
            <span style={{ width: 34, height: 34, borderRadius: 11, display: "grid", placeItems: "center", background: "rgba(140,130,255,.13)" }}><Cpu size={17}/></span>
            <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: "block", fontSize: 13 }}>{provider.label}</strong><small style={{ display: "block", opacity: .68 }}>{meta.description || "Connected model provider"}</small></span>
            <span style={{ fontSize: 10, fontWeight: 800, color: provider.configured ? "#43c88b" : "var(--muted, #999)" }}>{provider.configured ? "CONFIGURED" : "NOT CONNECTED"}</span>
            {active && <Check size={16}/>}
          </button>
          {provider.configured && Array.isArray(provider.models) && <label style={{ display: "grid", gap: 5, fontSize: 11, opacity: .85 }}>Model
            <select value={active && selectedModel ? selectedModel : provider.defaultModel} onChange={event => choose(provider.id, event.target.value)} style={{ width: "100%", padding: 9, borderRadius: 9, color: "inherit", background: "var(--surface, rgba(255,255,255,.06))", border: "1px solid var(--border, rgba(255,255,255,.14))" }}>
              {provider.models.map(model => <option key={model} value={model}>{model}{model === provider.defaultModel ? " · default" : ""}</option>)}
            </select>
          </label>}
          {!provider.configured && <small style={{ opacity: .58 }}>Server secret needed: {meta.env || "provider API credential"}</small>}
          <small style={{ opacity: .55 }}>Configured means a server credential exists; it does not guarantee live provider uptime.</small>
        </div>;
      })}
    </> : <div style={{ display: "grid", gap: 9 }}>
      <p style={{ margin: 0, fontSize: 12, opacity: .7 }}>Each provider has its own local conversation thread. Switching providers opens that provider's most recent thread; changing models within a provider keeps the current thread. AURORA's approval and safety layer remains shared.</p>
      {catalog.filter(provider => provider.configured).map(provider => <button type="button" key={provider.id} onClick={() => { choose(provider.id, provider.defaultModel || ""); setActiveTab("models"); }} style={{ ...button, display: "flex", alignItems: "center", gap: 10 }}><Cpu size={17}/><span style={{ flex: 1 }}><strong style={{ display: "block", fontSize: 13 }}>{provider.label}</strong><small style={{ opacity: .65 }}>Open in the unified chat</small></span><ChevronDown size={15}/></button>)}
      <div style={{ ...button, display: "flex", gap: 10, alignItems: "center" }}><ShieldCheck size={18}/><span><strong style={{ display: "block", fontSize: 13 }}>Microsoft ecosystem</strong><small style={{ opacity: .65 }}>Microsoft 365 / Graph integration requires its own OAuth connector. No Copilot model connection is claimed here.</small></span></div>
      <div style={{ ...button, display: "flex", gap: 10, alignItems: "center" }}><Sparkles size={18}/><span><strong style={{ display: "block", fontSize: 13 }}>AURORA Native</strong><small style={{ opacity: .65 }}>Core memory, planning, permissions and action orchestration.</small></span></div>
    </div>}
    <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 11, opacity: .62 }}><span>API credentials stay on the Cloudflare Worker.</span><button type="button" onClick={loadProviders} style={{ ...button, padding: "7px 9px", display: "flex", alignItems: "center", gap: 6 }}><RefreshCw size={13}/> Refresh</button></footer>
  </section>;
}
