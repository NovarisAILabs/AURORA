import { useEffect } from "react";
import { Activity, House, LogOut, Sparkles, UserRound, X } from "lucide-react";

const destinations = [
  { id: "home", label: "Home", Icon: House },
  { id: "tools", label: "Explore", Icon: Sparkles },
  { id: "activities", label: "Insights", Icon: Activity },
  { id: "profile", label: "Profile", Icon: UserRound }
];

export default function AuroraNavigationDrawer({ open, active, onClose, onNavigate, userLabel = "Your AURORA space", onSignOut }) {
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
        <nav className="aurora-nav-destinations" aria-label="Main destinations">
          <span className="aurora-nav-section-label">YOUR AURORA</span>
          {destinations.map(({ id, label, Icon }) => (
            <button type="button" key={id} className={"aurora-nav-destination" + (active === id ? " is-active" : "")}
              onClick={() => onNavigate(id)} aria-current={active === id ? "page" : undefined}>
              <Icon size={18}/><span>{label}</span>
            </button>
          ))}
        </nav>
        <footer className="aurora-nav-footer">
          <button type="button" className="aurora-nav-account" onClick={() => onNavigate("profile")}>
            <span className="aurora-nav-avatar"><UserRound size={17}/></span>
            <span><strong>{userLabel}</strong><small>Personalise your space</small></span>
          </button>
          {onSignOut && <button type="button" className="aurora-nav-signout" onClick={onSignOut}><LogOut size={15}/> Sign out</button>}
        </footer>
      </aside>
    </div>
  );
}
