import { useCallback, useEffect, useState } from "react";
import { Activity, LockKeyhole, RefreshCw, ShieldCheck, Database } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime.js";

const card = { border: "1px solid rgba(255,255,255,.12)", borderRadius: 16, background: "rgba(255,255,255,.035)", padding: 16 };
const muted = { color: "var(--muted,#9eabc0)", fontSize: 12, lineHeight: 1.6 };

export default function AdminWorkspacePanel() {
  const [status, setStatus] = useState(null);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const nextStatus = await auroraRuntime.workspaceCloudBridge.status();
      setStatus(nextStatus);
      if (!nextStatus.configured) {
        setRecords([]);
        setError("Cloud storage is not configured. Apply the workspace migration and configure the public Supabase URL and anon key.");
      } else if (!nextStatus.signedIn) {
        setRecords([]);
        setError("A verified administrator session is required.");
      } else if (!nextStatus.isAdmin) {
        setRecords([]);
        setError("This account does not have the trusted administrator claim. The server-side database policy remains the access boundary.");
      } else {
        const rows = await auroraRuntime.workspaceCloud.list("admin");
        setRecords(rows.map(row => ({
          key: row.workspace_key,
          revision: row.revision,
          updatedAt: row.updated_at,
          snapshotKeys: row.snapshot && typeof row.snapshot === "object" ? Object.keys(row.snapshot).slice(0, 24) : []
        })));
      }
      setCheckedAt(new Date().toISOString());
    } catch (cause) {
      setRecords([]);
      setError(cause?.message || "Admin workspace could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  return <section aria-label="Admin cloud workspace" style={{ display: "grid", gap: 12, margin: "18px 0" }}>
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <span style={{ ...muted, letterSpacing: ".12em", fontWeight: 800 }}>05 / PRIVILEGED STORAGE</span>
          <h2 style={{ margin: "5px 0", display: "flex", alignItems: "center", gap: 9 }}><Database size={20}/> Admin cloud workspace</h2>
          <p style={{ ...muted, margin: 0 }}>Separate from every user's private workspace. Read-only inventory in this first release; no user data or secrets are displayed.</p>
        </div>
        <button type="button" className="admin-refresh-button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} className={loading ? "admin-spinning" : ""}/> Refresh</button>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <span className="admin-status-chip">{status?.configured ? "CLOUD CONFIGURED" : "CLOUD NOT CONFIGURED"}</span>
        <span className="admin-status-chip">{status?.signedIn ? "ACCOUNT VERIFIED" : "SIGN-IN REQUIRED"}</span>
        <span className={"admin-status-chip " + (status?.isAdmin ? "" : "is-warning")}>{status?.isAdmin ? "TRUSTED ADMIN CLAIM" : "ADMIN CLAIM NOT VERIFIED"}</span>
      </div>
      {error && <p role="alert" style={{ ...muted, color: "#f0b5a9", marginTop: 12 }}>{error}</p>}
      {!error && <p style={muted}><ShieldCheck size={13} style={{ verticalAlign: "middle", marginRight: 5 }}/> Database row-level security independently enforces admin access on every request.</p>}
    </div>
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <strong style={{ display: "flex", alignItems: "center", gap: 8 }}><LockKeyhole size={16}/> Workspace inventory</strong>
        <span style={muted}>{records.length} record{records.length === 1 ? "" : "s"}</span>
      </div>
      {loading && <p style={muted}>Checking trusted account and loading admin workspace metadata…</p>}
      {!loading && !records.length && !error && <p style={muted}>No admin workspace records exist yet.</p>}
      {records.map(record => <div key={record.key} style={{ borderTop: "1px solid rgba(255,255,255,.09)", marginTop: 12, paddingTop: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><strong>{record.key}</strong><span style={muted}>Revision {record.revision || 1}</span></div>
        <p style={muted}>Updated {record.updatedAt ? new Date(record.updatedAt).toLocaleString() : "time unavailable"}</p>
        <p style={muted}>Snapshot sections: {record.snapshotKeys.length ? record.snapshotKeys.join(", ") : "No section metadata"}</p>
      </div>)}
      {checkedAt && <p style={{ ...muted, marginBottom: 0 }}><Activity size={12} style={{ verticalAlign: "middle", marginRight: 5 }}/> Last checked {new Date(checkedAt).toLocaleString()}</p>}
    </div>
  </section>;
}
