import { useCallback, useEffect, useState } from "react";
import { Activity, Database, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime.js";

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
        setError("This account does not have the trusted administrator claim. Database row-level security remains the access boundary.");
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

  return (
    <section className="admin-panel" aria-label="Admin cloud workspace" style={{ marginTop: 16 }}>
      <div className="admin-panel-head">
        <div>
          <span className="admin-section-kicker">06 / ACCOUNT STORAGE</span>
          <h2><Database size={19} /> Privileged workspace inventory</h2>
          <p>Admin-owned workspace metadata, isolated from every user's private workspace. Read-only in this release; snapshot values and credentials are never displayed.</p>
        </div>
        <button className="admin-refresh-button" type="button" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={14} className={loading ? "admin-spinning" : ""} /> Refresh
        </button>
      </div>
      <div className="admin-service-list" style={{ marginTop: 12 }}>
        <div className="admin-service-row">
          <div className="admin-service-icon"><ShieldCheck size={17} /></div>
          <div><strong>Cloud configuration</strong><small>{status?.configured ? "Supabase workspace storage is configured" : "Supabase workspace storage is not configured"}</small></div>
          <span className={"admin-status-chip " + (status?.configured ? "" : "is-warning")}>{status?.configured ? "READY" : "SETUP NEEDED"}</span>
        </div>
        <div className="admin-service-row">
          <div className="admin-service-icon"><LockKeyhole size={17} /></div>
          <div><strong>Administrator identity</strong><small>{status?.signedIn ? "Signed-in identity checked" : "A verified session is required"}</small></div>
          <span className={"admin-status-chip " + (status?.signedIn && status?.isAdmin ? "" : "is-warning")}>{status?.isAdmin ? "TRUSTED ADMIN" : "NOT VERIFIED"}</span>
        </div>
      </div>
      {error && <div role="alert" className="admin-error-panel" style={{ padding: 12, borderRadius: 12, marginTop: 12 }}>{error}</div>}
      <div style={{ marginTop: 14 }}>
        <div className="admin-panel-head">
          <div><span className="admin-section-kicker">INVENTORY</span><h3><Database size={16} /> Admin workspace records</h3></div>
          <span className="admin-panel-badge">{records.length} RECORD{records.length === 1 ? "" : "S"}</span>
        </div>
        {loading && <p className="admin-chart-note">Checking trusted account and loading workspace metadata…</p>}
        {!loading && !records.length && !error && <p className="admin-chart-note">No admin workspace records exist yet.</p>}
        {records.map(record => (
          <div key={record.key} className="admin-service-row" style={{ borderTop: "1px solid rgba(255,255,255,.09)", paddingTop: 12, marginTop: 10 }}>
            <div className="admin-service-icon"><Database size={16} /></div>
            <div style={{ minWidth: 0 }}>
              <strong>{record.key}</strong>
              <small>Revision {record.revision || 1} · Updated {record.updatedAt ? new Date(record.updatedAt).toLocaleString() : "time unavailable"}</small>
              <small>Snapshot sections: {record.snapshotKeys.length ? record.snapshotKeys.join(", ") : "No section metadata"}</small>
            </div>
          </div>
        ))}
      </div>
      {checkedAt && <p className="admin-chart-note" style={{ marginBottom: 0 }}><Activity size={12} /> Last checked {new Date(checkedAt).toLocaleString()}</p>}
    </section>
  );
}
