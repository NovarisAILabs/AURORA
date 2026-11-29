import { useEffect, useMemo, useState } from "react";
import { Activity, Clock3, House, LogOut, MessageCircle, Plus, Search, Settings2, Sparkles, UserRound, X } from "lucide-react";

const destinations = [
  { id: "home", label: "Home", Icon: House },
  { id: "chat", label: "Chat", Icon: MessageCircle },
  { id: "tools", label: "Explore", Icon: Sparkles },
  { id: "activities", label: "Insights", Icon: Activity },
  { id: "profile", label: "Profile", Icon: UserRound }
];

export default function AuroraNavigationDrawer({
  open, active, onClose, onNavigate, sessions = [], activeChatId,
  onSelectChat, onNewChat, userLabel = "Your AURORA space", onSignOut
}) {
  const [query, setQuery] = useState("");
  const recent = useMemo(() => {
    const value = query.trim().toLowerCase();
    return sessions
      .filter(session => !value || String(session.title || "").toLowerCase().includes(value) ||
        (session.messages || []).some(message => String(message.content || "").toLowerCase().includes(value)))
      .slice()
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 12);
  }, [sessions, query]);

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

  if (!open) return null;
  return (
    <div className="aurora-nav-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose?.(); }}>
      <aside className="aurora-nav-drawer" role="dialog" aria-modal="true" aria-label="AURORA navigation">
        <header className="aurora-nav-header">
          <div className="aurora-nav-brand"><span className="aurora-nav-mark"><i /></span><span><strong>AURORA</strong><small>PERSONAL INTELLIGENCE</small></span></div>
          <button type="button" className="aurora-nav-close" onClick={onClose} aria-label="Close navigation"><X size={19}/></button>
        </header>

        <button type="button" className="aurora-nav-new-chat" onClick={onNewChat}>
          <Plus size={17}/> <span>New chat</span>
        </button>

        <label className="aurora-nav-search">
          <Search size={16}/>
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations"/>
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={13}/></button>}
        </label>

        <nav className="aurora-nav-destinations" aria-label="Main destinations">
          <span className="aurora-nav-section-label">YOUR AURORA</span>
          {destinations.map(({ id, label, Icon }) => (
            <button type="button" key={id} className={"aurora-nav-destination" + (active === id || (id === "tools" && active === "tools") ? " is-active" : "")}
              onClick={() => onNavigate(id)} aria-current={active === id ? "page" : undefined}>
              <Icon size={18}/><span>{label}</span>
            </button>
          ))}
        </nav>

        <section className="aurora-nav-recent">
          <div className="aurora-nav-recent-heading"><span className="aurora-nav-section-label">RECENT CHATS</span><Clock3 size={14}/></div>
          {recent.length ? recent.map(session => (
            <button type="button" key={session.id} className={"aurora-nav-chat" + (session.id === activeChatId ? " is-active" : "")}
              onClick={() => onSelectChat?.(session)}>
              <MessageCircle size={15}/><span>{session.title || "New conversation"}</span>
            </button>
          )) : <p className="aurora-nav-empty">{query ? "No conversations found." : "Your conversations will appear here."}</p>}
        </section>

        <footer className="aurora-nav-footer">
          <button type="button" className="aurora-nav-account" onClick={() => onNavigate("profile")}>
            <span className="aurora-nav-avatar"><UserRound size={17}/></span>
            <span><strong>{userLabel}</strong><small>Personalise your space</small></span>
            <Settings2 size={16}/>
          </button>
          {onSignOut && <button type="button" className="aurora-nav-signout" onClick={onSignOut}><LogOut size={15}/> Sign out</button>}
        </footer>
      </aside>
    </div>
  );
}
