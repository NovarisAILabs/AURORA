import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

class AuroraStartupBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[AURORA startup] React failed to render the application.", error, info);
  }

  render() {
    if (this.state.error) {
      const message = String(this.state.error?.message || this.state.error || "Unknown startup error");
      return (
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#050812", color: "#edf5ff", fontFamily: "DM Sans, sans-serif" }}>
          <section style={{ width: "min(560px, 100%)", padding: 26, borderRadius: 22, border: "1px solid rgba(130,190,255,.22)", background: "rgba(12,22,40,.94)", boxShadow: "0 24px 80px rgba(0,0,0,.4)" }}>
            <div style={{ color: "#7ce7ff", fontSize: 11, letterSpacing: ".22em", fontWeight: 700 }}>AURORA · STARTUP RECOVERY</div>
            <h1 style={{ margin: "12px 0 8px", fontSize: 25 }}>AURORA could not open</h1>
            <p style={{ margin: "0 0 16px", color: "#aab9d0", lineHeight: 1.6 }}>The app encountered an error while building its interface. Your saved conversations and local data have not been cleared.</p>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 180, overflow: "auto", padding: 14, borderRadius: 12, background: "rgba(0,0,0,.28)", color: "#ffd5a6", fontSize: 12 }}>{message}</pre>
            <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 16, width: "100%", padding: "13px 16px", border: 0, borderRadius: 12, background: "linear-gradient(110deg,#5bd8ed,#8d9cff)", color: "#07111d", fontWeight: 750 }}>Reload AURORA</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById("root");
if (rootElement) {
  try {
    createRoot(rootElement).render(
      <React.StrictMode>
        <AuroraStartupBoundary>
          <App />
        </AuroraStartupBoundary>
      </React.StrictMode>
    );
  } catch (error) {
    console.error("[AURORA startup] Failed to mount React.", error);
    rootElement.innerHTML = '<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#050812;color:#edf5ff;font-family:system-ui"><section style="max-width:560px;padding:24px;border:1px solid #29415e;border-radius:18px;background:#0c1628"><h1>AURORA could not start</h1><p>The application failed before its interface could mount. Reload the page and check the browser console if the problem continues.</p><button onclick="location.reload()" style="padding:12px 18px;border:0;border-radius:10px;background:#79dff2;color:#07111d;font-weight:700">Reload AURORA</button></section></main>';
  }
} else {
  console.error("[AURORA startup] The #root mount element is missing.");
}
