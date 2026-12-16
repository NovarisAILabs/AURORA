import { useEffect, useMemo, useState } from "react";
import { Activity, LogOut, MessageSquare, Plus, Search, Sparkles, UserRound, X } from "lucide-react";

const destinations = [
  { id: "tools", label: "Explore", Icon: Sparkles },
  { id: "activities", label: "Insights", Icon: Activity },
  { id: "profile", label: "Settings & profile", Icon: UserRound }
];

export default function AuroraNavigationDrawer({
  open,
  active,
  onClose,
  onNavigate,
  userLabel = "Your AURORA space",
  onSignOut,
  conversations = [],
  activeConversationId = "",
  onNewChat,
  onSelectConversation,
  onUsePrompt
}) {
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = event => { if (event.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onClose]);

  const recent = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (Array.isArray(conversations) ? conversations : [])
      .filter(item => item && (item.messages || []).length)
      .filter(item => !term || String(item.title || "New chat").toLowerCase().includes(term)
        || (item.messages || []).some(message => String(message.content || "").toLowerCase().includes(term)))
      .slice(0, 80);
  }, [conversations, query]);

  const navigate = id => { onNavigate?.(id); onClose?.(); };
  const startNewChat = () => { onNewChat?.(); onClose?.(); };
  const selectChat = id => { onSelectConversation?.(id); onClose?.(); };
  const usePrompt = value => { onUsePrompt?.(value); onClose?.(); };

  return (
    <div className={"aurora-nav-shell" + (open ? " is-open" : "")}>
      {open && <button type="button" className="aurora-nav-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className="aurora-nav-drawer" aria-label="AURORA navigation">
        <header className="aurora-nav-header">
          <button type="button" className="aurora-nav-brand" onClick={() => navigate("home")} aria-label="AURORA home">
            <span className="aurora-nav-mark"><i /></span>
            <span><strong>AURORA</strong><small>PERSONAL INTELLIGENCE</small></span>
          </button>
          <button type="button" className="aurora-nav-close" onClick={onClose} aria-label="Close navigation"><X size={19}/></button>
        </header>

        <button type="button" className="aurora-nav-new-chat" onClick={startNewChat}>
          <Plus size={19}/><span>New chat</span>
        </button>

        <label className="aurora-nav-search">
          <Search size={17}/>
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search chats" aria-label="Search conversations"/>
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={15}/></button>}
        </label>

        <nav className="aurora-nav-destinations" aria-label="Main destinations">
          <button type="button" className={"aurora-nav-destination" + (active === "home" ? " is-active" : "")}
            onClick={() => navigate("home")} aria-current={active === "home" ? "page" : undefined}>
            <MessageSquare size={18}/><span>Chat</span>
          </button>
          {destinations.map(({ id, label, Icon }) => (
            <button type="button" key={id} className={"aurora-nav-destination" + (active === id ? " is-active" : "")}
              onClick={() => navigate(id)} aria-current={active === id ? "page" : undefined}>
              <Icon size={18}/><span>{label}</span>
            </button>
          ))}
        </nav>

        <section className="aurora-nav-launchers" aria-label="Workspace shortcuts">
          <div className="aurora-nav-recent-heading"><strong>WORKSPACES</strong><span>03</span></div>
          <button type="button" onClick={() => usePrompt("Draft a 5-slide pitch deck outline")}><span className="aurora-nav-launch-icon">S</span><span><strong>Slides</strong><small>Presentation outline</small></span></button>
          <button type="button" onClick={() => usePrompt("Create a spreadsheet for tracking a project budget")}><span className="aurora-nav-launch-icon">Σ</span><span><strong>Sheets</strong><small>Structured data and tables</small></span></button>
          <button type="button" onClick={() => usePrompt("Help me build and review this code project: ")}><span className="aurora-nav-launch-icon">⌘</span><span><strong>Visual Studio</strong><small>Code and project work</small></span></button>
        </section>

        <section className="aurora-nav-recent" aria-label="Recent conversations">
          <div className="aurora-nav-recent-heading"><strong>{query ? "Search results" : "Your chats"}</strong><span>{recent.length}</span></div>
          <div className="aurora-nav-chat-list">
            {recent.map(item => (
              <button type="button" key={item.id} title={item.title || "New chat"}
                className={"aurora-nav-chat" + (item.id === activeConversationId ? " is-active" : "")}
                onClick={() => selectChat(item.id)}>
                <MessageSquare size={15}/><span>{item.title || "New chat"}</span>
              </button>
            ))}
            {!recent.length && <p className="aurora-nav-empty">{query ? "No matching conversations." : "Your conversations will appear here."}</p>}
          </div>
        </section>

        <footer className="aurora-nav-footer">
          <button type="button" className="aurora-nav-account" onClick={() => navigate("profile")}>
            <span className="aurora-nav-avatar"><UserRound size={18}/></span>
            <span><strong>{userLabel}</strong><small>Account and preferences</small></span>
          </button>
          {onSignOut && <button type="button" className="aurora-nav-signout" onClick={onSignOut}><LogOut size={16}/> Sign out</button>}
        </footer>
      </aside>
    </div>
  );
}
