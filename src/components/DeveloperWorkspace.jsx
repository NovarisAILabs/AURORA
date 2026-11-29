import { useEffect, useMemo, useState } from "react";
import { Code2, FilePlus2, Eye, Save, Sparkles, Terminal, TestTube2, FolderOpen, ShieldCheck, PanelLeft } from "lucide-react";

const STORAGE_KEY = "aurora-developer-workspace-v1";
const shell = { display:"grid", gap:14, color:"var(--text,inherit)" };
const panel = { border:"1px solid rgba(255,255,255,.12)", borderRadius:18, padding:14, background:"rgba(255,255,255,.035)" };
const muted = { color:"var(--muted,#9eabc0)", fontSize:12, lineHeight:1.55 };
const button = { border:"1px solid rgba(255,255,255,.14)", borderRadius:11, padding:"9px 11px", background:"rgba(255,255,255,.045)", color:"inherit", cursor:"pointer", display:"inline-flex", alignItems:"center", gap:7 };
const primary = { ...button, border:0, background:"linear-gradient(120deg,#36bddb,#8173e8)", color:"#fff", fontWeight:700 };
const input = { width:"100%", boxSizing:"border-box", border:"1px solid rgba(255,255,255,.14)", borderRadius:10, padding:"10px 11px", background:"rgba(0,0,0,.2)", color:"inherit", outline:"none" };

const starterFiles = [
  { id:"readme", name:"README.md", language:"markdown", content:"# AURORA Project Canvas\n\nStart shaping an idea here. Create files, edit drafts and preview Markdown.\n\n> These are local workspace drafts, not repository files." },
  { id:"main", name:"main.js", language:"javascript", content:"// Your code draft\nfunction buildSomething() {\n  return \"AURORA\";\n}\n" }
];

export default function DeveloperWorkspace() {
  const [files,setFiles] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); return Array.isArray(saved?.files) && saved.files.length ? saved.files : starterFiles; }
    catch { return starterFiles; }
  });
  const [activeId,setActiveId] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")?.activeId || "readme"; } catch { return "readme"; }
  });
  const [view,setView] = useState("editor");
  const [newName,setNewName] = useState("");
  const [notice,setNotice] = useState("Local project canvas ready.");
  const [dirty,setDirty] = useState(false);
  const active = useMemo(() => files.find(file => file.id === activeId) || files[0], [files,activeId]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ files, activeId })); }
    catch { setNotice("Browser storage is full. Export or remove a draft before saving more."); }
  }, [files,activeId]);

  function updateContent(content) {
    setFiles(current => current.map(file => file.id === activeId ? { ...file, content } : file));
    setDirty(true);
  }
  function createFile(event) {
    event.preventDefault();
    const name = newName.trim();
    if (!name || files.some(file => file.name.toLowerCase() === name.toLowerCase())) {
      setNotice("Choose a unique file name."); return;
    }
    const extension = name.split(".").pop().toLowerCase();
    const language = ({ js:"javascript", jsx:"jsx", ts:"typescript", tsx:"tsx", css:"css", html:"html", json:"json", md:"markdown", py:"python" })[extension] || "text";
    const file = { id:"draft-" + Date.now().toString(36), name, language, content:"" };
    setFiles(current => [...current,file]);
    setActiveId(file.id);
    setNewName("");
    setView("editor");
    setDirty(false);
    setNotice(name + " created as a local draft.");
  }
  function saveDraft() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ files, activeId }));
      setDirty(false);
      setNotice("Saved locally on this device. No repository files were changed.");
    } catch { setNotice("Could not save: browser storage is unavailable or full."); }
  }
  function downloadDraft() {
    if (!active) return;
    const blob = new Blob([active.content], { type:"text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = active.name; anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Downloaded " + active.name + ".");
  }

  return <section style={shell} aria-label="AURORA Developer Workspace">
    <header style={{ ...panel, display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, flexWrap:"wrap", background:"linear-gradient(125deg,rgba(54,189,219,.10),rgba(129,115,232,.10))" }}>
      <div><div style={{ display:"flex", alignItems:"center", gap:7, fontSize:11, letterSpacing:".12em", opacity:.72, fontWeight:800 }}><Sparkles size={14}/> AURORA BUILD ENVIRONMENT</div><h2 style={{ margin:"7px 0 3px", fontSize:22 }}>Developer workspace</h2><p style={{ ...muted, margin:0 }}>One place for code, canvas, project context and build workflows.</p></div>
      <span style={{ ...muted, border:"1px solid rgba(255,255,255,.14)", borderRadius:30, padding:"6px 9px" }}>Local canvas · v1</span>
    </header>

    <div style={{ ...panel, display:"flex", gap:10, alignItems:"flex-start", borderColor:"rgba(242,184,75,.35)" }}>
      <ShieldCheck size={18} style={{ flexShrink:0, marginTop:2 }}/>
      <div><strong style={{ fontSize:13 }}>Repository execution is not connected yet</strong><p style={{ ...muted, margin:"4px 0 0" }}>You can create, edit, preview and download local drafts here. GitHub repository writes, isolated terminal execution, test runs and production builds remain disabled until AURORA's trusted Developer adapter is connected. This workspace will not pretend a draft is a deployed change.</p></div>
    </div>

    <div style={{ display:"grid", gridTemplateColumns:"minmax(190px, .7fr) minmax(0, 1.8fr)", gap:12 }}>
      <aside style={{ ...panel, minWidth:0 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:6 }}><strong style={{ fontSize:13 }}><FolderOpen size={15} style={{ verticalAlign:"-3px", marginRight:6 }}/>Project files</strong><span style={muted}>{files.length}</span></div>
        <form onSubmit={createFile} style={{ display:"flex", gap:6, margin:"12px 0" }}>
          <input value={newName} onChange={event=>setNewName(event.target.value)} placeholder="new-file.js" aria-label="New file name" style={{ ...input, minWidth:0, padding:"8px" }}/>
          <button type="submit" style={{ ...primary, padding:"8px" }} aria-label="Create file"><FilePlus2 size={16}/></button>
        </form>
        <div style={{ display:"grid", gap:5 }}>
          {files.map(file=><button key={file.id} type="button" onClick={()=>{setActiveId(file.id);setDirty(false);}} style={{ ...button, justifyContent:"flex-start", width:"100%", borderColor:file.id===activeId?"rgba(70,190,220,.6)":"rgba(255,255,255,.08)", background:file.id===activeId?"rgba(54,189,219,.12)":"transparent", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}><Code2 size={14}/>{file.name}</button>)}
        </div>
        <p style={{ ...muted, marginTop:14 }}>Files are stored in this browser's local storage until exported.</p>
      </aside>

      <main style={{ ...panel, minWidth:0, display:"grid", gap:10 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, flexWrap:"wrap" }}>
          <div><strong>{active?.name || "No file selected"}</strong><p style={{ ...muted, margin:"3px 0 0" }}>{active?.language || "text"} · {dirty?"Unsaved edits":"Saved draft"}</p></div>
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            <button type="button" style={button} onClick={()=>setView("editor")} aria-pressed={view==="editor"}><Code2 size={14}/>Editor</button>
            <button type="button" style={button} onClick={()=>setView("canvas")} aria-pressed={view==="canvas"}><Eye size={14}/>Canvas</button>
            <button type="button" style={button} onClick={()=>setView("terminal")} aria-pressed={view==="terminal"}><Terminal size={14}/>Terminal</button>
            <button type="button" style={button} onClick={()=>setView("tests")} aria-pressed={view==="tests"}><TestTube2 size={14}/>Tests</button>
          </div>
        </div>
        {view==="editor" && <textarea aria-label="Code and document editor" spellCheck={active?.language==="markdown"} value={active?.content || ""} onChange={event=>updateContent(event.target.value)} style={{ ...input, minHeight:360, resize:"vertical", fontFamily:"ui-monospace,SFMono-Regular,Consolas,monospace", fontSize:13, lineHeight:1.65, tabSize:2, whiteSpace:"pre", overflowWrap:"normal" }}/>}
        {view==="canvas" && <div style={{ ...input, minHeight:360, overflow:"auto", background:"rgba(255,255,255,.025)" }}><div style={{ ...muted, marginBottom:10 }}>LIVE TEXT PREVIEW · {active?.name}</div>{active?.language==="markdown" ? <pre style={{ whiteSpace:"pre-wrap", overflowWrap:"anywhere", fontFamily:"inherit", lineHeight:1.7, margin:0 }}>{active.content}</pre> : <pre style={{ whiteSpace:"pre-wrap", overflowWrap:"anywhere", fontFamily:"ui-monospace,monospace", fontSize:12, lineHeight:1.65, margin:0 }}>{active?.content}</pre>}</div>}
        {view==="terminal" && <div style={{ ...input, minHeight:240, display:"grid", alignContent:"center", gap:8 }}><Terminal size={24}/><strong>Isolated terminal is not connected</strong><p style={muted}>AURORA will add a permission-scoped execution environment with resource limits, command logs and explicit approval for consequential operations. No commands can run from this preview.</p></div>}
        {view==="tests" && <div style={{ ...input, minHeight:240, display:"grid", alignContent:"center", gap:8 }}><TestTube2 size={24}/><strong>No test runner connected</strong><p style={muted}>When the trusted build adapter is ready, this panel will show actual test output, build status and verification receipts. Nothing has been run.</p></div>}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, flexWrap:"wrap" }}>
          <span role="status" style={muted}>{notice}</span>
          <div style={{ display:"flex", gap:7 }}><button type="button" style={button} onClick={downloadDraft}><PanelLeft size={14}/>Export file</button><button type="button" style={primary} onClick={saveDraft}><Save size={14}/>Save draft</button></div>
        </div>
      </main>
    </div>
  </section>;
}
