import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownToLine, Check, ChevronRight, Code2, Eye, FilePlus2, Files, FolderOpen, History, Layers3, Plus, Save, Sparkles, X } from "lucide-react";
import { auroraRuntime } from "../core/aurora-runtime";

const workspace = auroraRuntime.workspace;
const panel = { border: "1px solid rgba(255,255,255,.11)", borderRadius: 16, background: "rgba(255,255,255,.035)" };
const muted = { color: "var(--muted,#9eabc0)", fontSize: 12, lineHeight: 1.55 };
const control = { border: "1px solid rgba(255,255,255,.14)", borderRadius: 10, padding: "9px 11px", background: "rgba(255,255,255,.045)", color: "inherit", cursor: "pointer" };
const primary = { ...control, border: 0, background: "linear-gradient(120deg,#36bddb,#8173e8)", color: "#fff", fontWeight: 750 };

const panels = [
  ["overview", "Overview", Layers3],
  ["files", "Files", Files],
  ["editor", "Editor", Code2],
  ["canvas", "Canvas", Eye],
  ["preview", "Preview", Sparkles],
  ["activity", "Activity", Activity],
  ["history", "History", History]
];

function downloadFile(file) {
  const blob = new Blob([file.content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.path.split("/").pop() || "aurora-file.txt";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AuroraWorkspace({ onClose, initialPanel = "overview", embedded = false }) {
  const [snapshot, setSnapshot] = useState(() => workspace.getState());
  const [activePanel, setActivePanel] = useState(initialPanel);
  const [activeFileId, setActiveFileId] = useState(() => workspace.getActiveProject()?.files?.[0]?.id || "");
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [notice, setNotice] = useState("Shared workspace ready.");
  const [cloudStatus, setCloudStatus] = useState({ configured: false, signedIn: false, isAdmin: false, automaticSync: false });
  const [pendingBackup, setPendingBackup] = useState(null);

  useEffect(() => workspace.subscribe(setSnapshot), []);
  useEffect(() => { let active = true; auroraRuntime.workspaceCloudBridge.status().then(value => { if (active) setCloudStatus(value); }).catch(() => { if (active) setCloudStatus({ configured: false, signedIn: false, isAdmin: false, automaticSync: false }); }); return () => { active = false; }; }, []);
  const projects = snapshot.projects || [];
  const activeProject = projects.find(project => project.id === snapshot.activeProjectId) || projects[0] || null;
  const activeFile = activeProject?.files?.find(file => file.id === activeFileId) || activeProject?.files?.[0] || null;
  const history = useMemo(() => (activeProject?.history || []).filter(item => !activeFile || item.fileId === activeFile.id), [activeProject, activeFile]);
  const activity = activeProject?.activity || [];

  useEffect(() => {
    if (activeFile) {
      setActiveFileId(activeFile.id);
      setDraft(activeFile.content || "");
      setDirty(false);
    } else {
      setActiveFileId("");
      setDraft("");
      setDirty(false);
    }
  }, [activeProject?.id, activeFile?.id]);

  function run(action) {
    try { action(); setNotice("Workspace updated."); }
    catch (error) { setNotice(error?.message || "Workspace action could not be completed."); }
  }
  function saveDraft() {
    if (!activeProject || !activeFile) return;
    run(() => {
      workspace.updateFile(activeProject.id, activeFile.id, draft);
      workspace.addActivity(activeProject.id, "Saved " + activeFile.path + " in the shared workspace.", "file.saved");
      setDirty(false);
      setNotice("Saved " + activeFile.path + ". The update is available to other AURORA workspace surfaces.");
    });
  }
  function createFile(event) {
    event.preventDefault();
    if (!activeProject || !newFilePath.trim()) return;
    run(() => {
      const file = workspace.createFile(activeProject.id, newFilePath.trim());
      setActiveFileId(file.id);
      setDraft(file.content);
      setDirty(false);
      setNewFilePath("");
      setActivePanel("editor");
      setNotice("Created " + file.path + ".");
    });
  }
  function createProject(event) {
    event.preventDefault();
    if (!newProjectName.trim()) return;
    run(() => {
      const project = workspace.createProject({ name: newProjectName.trim() });
      setNewProjectName("");
      setShowProjectForm(false);
      setActiveFileId(project.files[0]?.id || "");
      setActivePanel("overview");
      setNotice("Created " + project.name + ".");
    });
  }
  function selectFile(file) {
    if (dirty && !window.confirm("Discard unsaved changes and open another file?")) return;
    setActiveFileId(file.id);
    setDraft(file.content || "");
    setDirty(false);
    setActivePanel("editor");
  }
  function downloadWorkspaceBackup() {
    try {
      const backup = auroraRuntime.workspaceCloudBridge.createBackup();
      const blob = new Blob([JSON.stringify({ format: "aurora-workspace-backup-v1", createdAt: backup.createdAt, snapshot: backup.snapshot }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "aurora-workspace-backup.json";
      anchor.click();
      URL.revokeObjectURL(url);
      setPendingBackup(backup);
      setNotice("Backup exported. Keep that file safe; you can now explicitly upload the reviewed snapshot.");
    } catch (error) { setNotice(error?.message || "Workspace backup could not be created."); }
  }
  async function uploadReviewedBackup() {
    if (!pendingBackup) return;
    if (!window.confirm("Upload this exact reviewed workspace backup to your signed-in AURORA account? This will not overwrite your local workspace.")) return;
    try {
      const result = await auroraRuntime.workspaceCloudBridge.pushBackup(pendingBackup, { confirmUpload: true });
      setPendingBackup(null);
      setNotice("Workspace backup uploaded to your private account cloud space (revision " + result.revision + ").");
    } catch (error) { setNotice(error?.message || "Workspace cloud upload failed."); }
  }
  function restore(item) {
    run(() => {
      const file = workspace.restoreRevision(activeProject.id, item.id);
      setActiveFileId(file.id);
      setDraft(file.content);
      setDirty(false);
      setNotice("Restored an earlier version of " + file.path + ".");
    });
  }

  const body = <section className={"aurora-shared-workspace" + (embedded ? " is-embedded" : "")} aria-label="AURORA shared workspace">
    <style>{`
      .aurora-shared-workspace{color:var(--text,inherit);display:grid;gap:12px;min-width:0}
      .aurora-shared-workspace .asw-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px}
      .aurora-shared-workspace .asw-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 1px 8px}
      .aurora-shared-workspace .asw-tab{white-space:nowrap;display:inline-flex;align-items:center;gap:7px;padding:9px 11px;border:1px solid rgba(255,255,255,.12);border-radius:11px;background:rgba(255,255,255,.035);color:inherit;cursor:pointer;font-size:12px}
      .aurora-shared-workspace .asw-tab[aria-pressed=true]{border-color:rgba(75,198,225,.6);background:rgba(54,189,219,.14)}
      .aurora-shared-workspace .asw-grid{display:grid;grid-template-columns:minmax(190px,.72fr) minmax(0,1.8fr);gap:12px;min-height:390px}
      .aurora-shared-workspace .asw-file{display:flex;align-items:center;gap:8px;width:100%;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .aurora-shared-workspace .asw-editor{width:100%;min-height:390px;resize:vertical;box-sizing:border-box;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;background:rgba(0,0,0,.22);color:inherit;font:13px/1.7 ui-monospace,SFMono-Regular,Consolas,monospace;tab-size:2}
      .aurora-shared-workspace .asw-card{padding:14px;min-width:0}
      .aurora-shared-workspace .asw-list{display:grid;gap:7px}
      .aurora-shared-workspace .asw-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid rgba(255,255,255,.08)}
      .aurora-shared-workspace .asw-input{min-width:0;width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:10px;background:rgba(0,0,0,.2);color:inherit}
      .aurora-shared-workspace .asw-preview{width:100%;min-height:430px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:#fff;color:#111}
      .aurora-shared-workspace .asw-muted{color:var(--muted,#9eabc0);font-size:12px;line-height:1.55}
      @media(max-width:720px){.aurora-shared-workspace .asw-grid{grid-template-columns:1fr;min-height:0}.aurora-shared-workspace .asw-editor{min-height:300px}.aurora-shared-workspace .asw-preview{min-height:360px}}
    `}</style>
    <header className="asw-header" style={panel}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 10, letterSpacing: ".13em", opacity: .72, fontWeight: 800 }}><Sparkles size={14}/> AURORA SHARED WORKSPACE</div>
        <h2 style={{ margin: "6px 0 2px", fontSize: 21 }}>{activeProject?.name || "Workspace"}</h2>
        <p className="asw-muted" style={{ margin: 0 }}>One project context shared across AURORA's workspace surfaces.</p>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
        <select aria-label="Active project" value={activeProject?.id || ""} onChange={event => run(() => { const project = workspace.setActiveProject(event.target.value); setActiveFileId(project.files[0]?.id || ""); setDirty(false); })} style={{ ...control, maxWidth: 190 }}>
          {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
        <button type="button" style={control} onClick={() => setShowProjectForm(value => !value)}><Plus size={14}/> Project</button>
        {onClose && <button type="button" style={control} onClick={onClose} aria-label="Close workspace"><X size={17}/></button>}
      </div>
    </header>
    {showProjectForm && <form onSubmit={createProject} style={{ ...panel, padding: 12, display: "flex", gap: 8 }}>
      <input className="asw-input" value={newProjectName} onChange={event => setNewProjectName(event.target.value)} placeholder="New project name" aria-label="New project name"/>
      <button type="submit" style={primary}>Create</button>
    </form>}
    <nav className="asw-tabs" aria-label="Workspace panels">
      {panels.map(([id, label, Icon]) => <button key={id} type="button" className="asw-tab" aria-pressed={activePanel === id} onClick={() => setActivePanel(id)}><Icon size={15}/>{label}</button>)}
    </nav>

    {activePanel === "overview" && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
      <div className="asw-card" style={panel}><strong>Project files · {activeProject?.files?.length || 0}</strong><div className="asw-list" style={{ marginTop: 10 }}>{(activeProject?.files || []).slice(0, 8).map(file => <button key={file.id} type="button" className="asw-file" style={control} onClick={() => selectFile(file)}><Code2 size={14}/>{file.path}</button>)}</div><button type="button" style={{ ...primary, marginTop: 12 }} onClick={() => setActivePanel("files")}>Manage files <ChevronRight size={14}/></button></div>
      <div className="asw-card" style={panel}><strong>Recent activity</strong><div className="asw-list" style={{ marginTop: 8 }}>{activity.slice(0, 6).map(item => <div className="asw-row" key={item.id}><span style={{ fontSize: 12 }}>{item.message}</span><small className="asw-muted">{new Date(item.createdAt).toLocaleDateString()}</small></div>)}{!activity.length && <p className="asw-muted">Project activity will appear here.</p>}</div></div>
      <div className="asw-card" style={panel}><strong>Private cloud workspace</strong><p className="asw-muted">{cloudStatus.signedIn ? "Signed in to your AURORA account. " : "Cloud sync is not connected. "}{cloudStatus.configured ? "Supabase workspace storage is configured." : "Supabase URL and public anon key are not configured."} Automatic uploads are off.</p><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><button type="button" style={control} onClick={downloadWorkspaceBackup}><ArrowDownToLine size={14}/> Download backup</button><button type="button" style={primary} disabled={!pendingBackup || !cloudStatus.configured || !cloudStatus.signedIn} onClick={uploadReviewedBackup}><Save size={14}/> Upload reviewed backup</button></div><p className="asw-muted">{pendingBackup ? "A reviewed backup is ready. Upload only after keeping the downloaded copy." : "Download a backup first. Upload requires a separate confirmation and will not replace local data."}</p></div>
      <div className="asw-card" style={panel}><strong>Workspace status</strong><p className="asw-muted">Local project storage is active. The same project data is used by the chat workspace and Developer tab on this device.</p><p className="asw-muted">Cloud project sync, repository access, terminal execution and build services are separate integrations and are not claimed as connected.</p><span style={{ ...muted, display: "inline-flex", alignItems: "center", gap: 6 }}><Check size={14}/> Shared local project context</span></div>
    </div>}

    {activePanel === "files" && <div className="asw-grid">
      <aside className="asw-card" style={panel}>
        <strong>Project explorer</strong>
        <form onSubmit={createFile} style={{ display: "flex", gap: 6, margin: "12px 0" }}><input className="asw-input" value={newFilePath} onChange={event => setNewFilePath(event.target.value)} placeholder="src/new-file.js" aria-label="New file path"/><button type="submit" style={primary} aria-label="Create file"><FilePlus2 size={15}/></button></form>
        <div className="asw-list">{(activeProject?.files || []).map(file => <button key={file.id} type="button" className="asw-file" style={{ ...control, borderColor: file.id === activeFile?.id ? "rgba(75,198,225,.6)" : "rgba(255,255,255,.12)" }} onClick={() => selectFile(file)}><Code2 size={14}/>{file.path}</button>)}</div>
      </aside>
      <main className="asw-card" style={panel}><strong>{activeFile?.path || "No file selected"}</strong><p className="asw-muted">Choose a file to edit it in the Editor panel.</p>{activeFile && <button type="button" style={primary} onClick={() => setActivePanel("editor")}>Open editor <ChevronRight size={14}/></button>}</main>
    </div>}

    {activePanel === "editor" && <div className="asw-grid">
      <aside className="asw-card" style={panel}><strong>Files</strong><div className="asw-list" style={{ marginTop: 10 }}>{(activeProject?.files || []).map(file => <button key={file.id} type="button" className="asw-file" style={{ ...control, borderColor: file.id === activeFile?.id ? "rgba(75,198,225,.6)" : "rgba(255,255,255,.12)" }} onClick={() => selectFile(file)}><Code2 size={14}/>{file.path}</button>)}</div></aside>
      <main className="asw-card" style={panel}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}><div><strong>{activeFile?.path || "No file selected"}</strong><p className="asw-muted" style={{ margin: "3px 0 0" }}>{activeFile?.language || "text"} · {dirty ? "Unsaved changes" : "Saved version"}</p></div><div style={{ display: "flex", gap: 6 }}><button type="button" style={control} onClick={() => activeFile && downloadFile({ ...activeFile, content: draft })}><ArrowDownToLine size={14}/> Export</button><button type="button" style={primary} disabled={!dirty || !activeFile} onClick={saveDraft}><Save size={14}/> Save</button></div></div>
        <textarea className="asw-editor" aria-label="Shared project editor" spellCheck={activeFile?.language === "markdown"} value={draft} onChange={event => { setDraft(event.target.value); setDirty(true); }} placeholder="Start writing or coding..."/>
      </main>
    </div>}

    {activePanel === "canvas" && <div className="asw-card" style={panel}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><div><strong>Canvas · {activeFile?.path || "Select a file"}</strong><p className="asw-muted">A live reading surface for project notes and text artifacts. Rich interactive canvas tools will be added in the Creator stage.</p></div>{activeFile && <button type="button" style={control} onClick={() => setActivePanel("editor")}><Code2 size={14}/> Edit source</button>}</div>
      <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit", lineHeight: 1.75, minHeight: 320, padding: 16, borderRadius: 12, background: "rgba(0,0,0,.16)" }}>{activeFile?.content || "Choose a file to view its content."}</pre>
    </div>}

    {activePanel === "preview" && <div className="asw-card" style={panel}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}><div><strong>Static project preview</strong><p className="asw-muted">HTML is rendered in a sandboxed frame without script or network permissions.</p></div>{activeFile && <button type="button" style={control} onClick={() => setActivePanel("editor")}><Code2 size={14}/> Edit source</button>}</div>
      {activeFile?.language === "html" ? <iframe className="asw-preview" title="Sandboxed HTML preview" sandbox="" srcDoc={activeFile.content}/> : <pre style={{ ...muted, whiteSpace: "pre-wrap", overflowWrap: "anywhere", padding: 14, minHeight: 250, borderRadius: 12, background: "rgba(0,0,0,.18)" }}>{activeFile?.content || "Select an HTML file to see a rendered preview."}</pre>}
    </div>}

    {activePanel === "activity" && <div className="asw-card" style={panel}><strong>Project activity</strong>{activity.length ? activity.map(item => <div className="asw-row" key={item.id}><div><strong style={{ fontSize: 12 }}>{item.message}</strong><p className="asw-muted" style={{ margin: "3px 0 0" }}>{item.type}</p></div><small className="asw-muted">{new Date(item.createdAt).toLocaleString()}</small></div>) : <p className="asw-muted">No activity recorded yet.</p>}</div>}

    {activePanel === "history" && <div className="asw-card" style={panel}><strong>Version history · {history.length}</strong><p className="asw-muted">Saved file revisions can be restored. This history is local to this device until cloud project sync is implemented.</p>{history.length ? history.map(item => <div className="asw-row" key={item.id}><div><strong style={{ fontSize: 12 }}>{item.path}</strong><p className="asw-muted" style={{ margin: "3px 0 0" }}>{new Date(item.savedAt).toLocaleString()}</p></div><button type="button" style={control} onClick={() => restore(item)}>Restore version</button></div>) : <p className="asw-muted">Save a file after editing to create its first revision.</p>}</div>}

    <footer style={{ ...muted, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><span role="status">{notice}{dirty ? " · Unsaved changes" : ""}</span><span>Local-first · No production changes</span></footer>
  </section>;

  if (embedded) return body;
  return <div role="dialog" aria-modal="true" aria-label="AURORA shared workspace" style={{ position: "fixed", inset: 0, zIndex: 10040, display: "grid", placeItems: "center", padding: 12, background: "rgba(3,7,16,.78)", backdropFilter: "blur(12px)" }}>
    <div style={{ width: "min(1180px,100%)", height: "min(94dvh,960px)", overflow: "auto", border: "1px solid rgba(255,255,255,.15)", borderRadius: 22, padding: 14, background: "linear-gradient(150deg,rgba(18,25,42,.98),rgba(8,13,25,.98))", boxShadow: "0 30px 100px rgba(0,0,0,.5)" }}>{body}</div>
  </div>;
}
