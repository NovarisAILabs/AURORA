import { Component } from "react";

export default class AgentWorkspaceBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("AURORA Agents workspace crashed", error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    const message = String(this.state.error?.message || this.state.error || "Unknown render error");
    return (
      <section className="utility-page" style={{ maxWidth: 760, margin: "24px auto", padding: 20, border: "1px solid rgba(255,110,110,.35)", borderRadius: 18, background: "rgba(255,255,255,.04)" }}>
        <p className="panel-eyebrow">AURORA INTELLIGENCE · AGENTS</p>
        <h1>Agents workspace needs attention<span>.</span></h1>
        <p style={{ color: "var(--muted,#9eabc0)", lineHeight: 1.6 }}>The Agents screen hit a runtime error. AURORA has kept the rest of the app available instead of leaving you with a blank page.</p>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 12, padding: 12, borderRadius: 10, background: "rgba(0,0,0,.25)" }}>{message}</pre>
        <button type="button" onClick={() => this.setState({ error: null })} style={{ border: 0, borderRadius: 11, padding: "10px 14px", color: "#fff", background: "linear-gradient(120deg,#36bddb,#8173e8)", fontWeight: 700 }}>Try Agents again</button>
      </section>
    );
  }
}
