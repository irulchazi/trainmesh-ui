import {
  Activity,
  ArrowUpRight,
  Bot,
  CalendarDays,
  Calculator,
  ChevronDown,
  DatabaseZap,
  Flag,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { useDistanceUnit } from "../lib/unit-context";
import { dataSource, isDemoMode } from "../lib/data-source";
import type { AthleteSession } from "../lib/types";
import { AiChatSidebar } from "./ai-chat-sidebar";
import { BrandMark } from "./brand-mark";

const SIDEBAR_KEY = "trainmesh-sidebar-collapsed";
const CHAT_DOCK_QUERY = "(min-width: 1280px)";

function subscribeToChatLayout(onChange: () => void) {
  const query = window.matchMedia(CHAT_DOCK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getChatDocked() {
  return typeof window !== "undefined" && window.matchMedia(CHAT_DOCK_QUERY).matches;
}

function getServerChatDocked() { return false; }

function getSidebarCollapsed() {
  try { return typeof window !== "undefined" && window.localStorage.getItem(SIDEBAR_KEY) === "true"; }
  catch { return false; }
}

const navItems = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/activities", label: "Activities", icon: Activity, end: false },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, end: false },
  { to: "/performance", label: "Performance", icon: TrendingUp, end: false },
  { to: "/hall-of-fame", label: "Hall of Fame", icon: Trophy, end: false },
  { to: "/sources", label: "Sources & imports", icon: DatabaseZap, end: false },
];

function navClass({ isActive }: { isActive: boolean }) {
  return `nav-link${isActive ? " nav-link--active" : ""}`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const performanceActive = pathname === "/performance" || pathname.startsWith("/performance/");
  const [performanceOpen, setPerformanceOpen] = useState(performanceActive);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(getSidebarCollapsed);
  const isChatDocked = useSyncExternalStore(subscribeToChatLayout, getChatDocked, getServerChatDocked);
  const [chatPreference, setChatPreference] = useState<boolean | null>(null);
  const chatOpen = chatPreference ?? isChatDocked;
  const chatToggleRef = useRef<HTMLButtonElement>(null);
  const [session, setSession] = useState<AthleteSession | null>(null);
  const [error, setError] = useState("");
  const { unit, setUnit } = useDistanceUnit();

  useEffect(() => {
    let active = true;
    void dataSource.getSession()
      .then((next) => { if (active) setSession(next); })
      .catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : "Unable to load your account."); });
    return () => { active = false; };
  }, []);

  async function signOut() {
    try { await dataSource.logout(); window.location.assign("/login"); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to sign out."); }
  }

  function closeMobileNav() {
    setMobileOpen(false);
  }

  function toggleMobileNav() {
    setMobileOpen((open) => !open);
  }

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try { window.localStorage.setItem(SIDEBAR_KEY, String(next)); }
    catch { /* Keep the preference in memory when storage is unavailable. */ }
  }

  function toggleChat() {
    setMobileOpen(false);
    setChatPreference(!chatOpen);
  }

  function closeChat() {
    setChatPreference(false);
    chatToggleRef.current?.focus();
  }

  function selectKilometers() {
    setUnit("km");
  }

  function selectMiles() {
    setUnit("mi");
  }

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className={`sidebar${mobileOpen ? " sidebar--open" : ""}${sidebarCollapsed ? " sidebar--collapsed" : ""}`} aria-label="Main navigation">
        <div className="sidebar-inner">
          <div className="sidebar-header">
            <NavLink to="/" className="brand" onClick={closeMobileNav} aria-label="TrainMesh overview">
              <BrandMark />
              <span className="brand-name">trainmesh<span className="brand-dot">.</span></span>
            </NavLink>
            <button type="button" className="sidebar-toggle" onClick={toggleSidebar} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!sidebarCollapsed} aria-controls="workspace-navigation" title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
              {sidebarCollapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
            </button>
            <button type="button" className="sidebar-mobile-close sidebar-toggle" onClick={closeMobileNav} aria-label="Close menu"><X size={19} aria-hidden="true" /></button>
          </div>

          <div className="sidebar-caption">WORKSPACE</div>
          <nav id="workspace-navigation" className="nav-list">
            {navItems.map(({ to, label, icon: Icon, end }) => to === "/performance" ? (
              <div key={to} className="nav-group">
                <button type="button" className={`nav-link nav-group-toggle${performanceActive ? " nav-link--active" : ""}`} onClick={() => setPerformanceOpen((open) => !open)} aria-expanded={performanceOpen} aria-controls="performance-navigation" aria-label="Performance" title={sidebarCollapsed ? "Performance" : undefined}>
                  <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                  <span>Performance</span>
                  <ChevronDown className="nav-group-chevron" size={15} aria-hidden="true" />
                </button>
                <div id="performance-navigation" className="nav-submenu" hidden={!performanceOpen}>
                  <NavLink to="/performance" end className={({ isActive }) => `${navClass({ isActive })} nav-child-link`} onClick={closeMobileNav} aria-label="Relative Effort" title={sidebarCollapsed ? "Relative Effort" : undefined}>
                    <HeartPulse size={17} aria-hidden="true" /><span>Relative Effort</span>
                  </NavLink>
                  <NavLink to="/performance/race-prediction" className={({ isActive }) => `${navClass({ isActive })} nav-child-link`} onClick={closeMobileNav} aria-label="Race Prediction" title={sidebarCollapsed ? "Race Prediction" : undefined}>
                    <Flag size={17} aria-hidden="true" /><span>Race Prediction</span>
                  </NavLink>
                  <NavLink to="/performance/pace-calculator" className={({ isActive }) => `${navClass({ isActive })} nav-child-link`} onClick={closeMobileNav} aria-label="Pace Calculator" title={sidebarCollapsed ? "Pace Calculator" : undefined}>
                    <Calculator size={17} aria-hidden="true" /><span>Pace Calculator</span>
                  </NavLink>
                </div>
              </div>
            ) : (
              <NavLink key={to} to={to} end={end} className={navClass} onClick={closeMobileNav} aria-label={label} title={sidebarCollapsed ? label : undefined}>
                <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="sidebar-spacer" />
          <div className="sidebar-note">
            <span className="sidebar-note-icon"><ArrowUpRight size={18} aria-hidden="true" /></span>
            <strong>One place for your progress.</strong>
            <span>{isDemoMode ? "Garmin activity preview" : "Private activity history"}</span>
          </div>
          <div className="sidebar-footer"><span className="avatar" title={session?.athlete.displayName} aria-label={session?.athlete.displayName ?? "Athlete"}>{session?.athlete.displayName.charAt(0).toUpperCase() ?? "A"}</span><span className="sidebar-profile"><strong>{session?.athlete.displayName ?? (isDemoMode ? "Demo athlete" : "Athlete")}</strong><small>{session?.athlete.email ?? "Personal workspace"}</small></span>{!isDemoMode && <button type="button" className="sign-out" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut className="sign-out-icon" size={18} aria-hidden="true" /><span>Sign out</span></button>}</div>
        </div>
      </aside>

      {mobileOpen && <button className="mobile-scrim" type="button" onClick={closeMobileNav} aria-label="Close navigation" />}

      <div className="app-main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" type="button" onClick={toggleMobileNav} aria-label={mobileOpen ? "Close menu" : "Open menu"} aria-expanded={mobileOpen}>
            {mobileOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <div className="topbar-path"><span>Workspace</span><span className="topbar-slash">/</span><strong>Training history</strong></div>
          <div className="topbar-right">
            <span className="demo-pill"><span className="demo-dot" /> {isDemoMode ? "Demo data" : "Live data"}</span>
            <div className="unit-switch" aria-label="Distance unit">
              <button type="button" onClick={selectKilometers} className={unit === "km" ? "unit-active" : ""} aria-pressed={unit === "km"}>km</button>
              <button type="button" onClick={selectMiles} className={unit === "mi" ? "unit-active" : ""} aria-pressed={unit === "mi"}>mi</button>
            </div>
            <button ref={chatToggleRef} type="button" className={`chat-toggle${chatOpen ? " chat-toggle--active" : ""}`} onClick={toggleChat} aria-label={chatOpen ? "Close AI chat" : "Open AI chat"} aria-expanded={chatOpen} aria-controls="ai-chat-panel" title="Chat with AI">
              <Bot size={16} aria-hidden="true" /><span>Chat with AI</span>
            </button>
          </div>
        </header>
        <div className="mobile-brand-bar">
          <BrandMark />
          <span>trainmesh<span className="brand-dot">.</span></span>
        </div>
        <main id="main-content" className="page-content" tabIndex={-1}>{error && <p className="form-error" role="alert">{error}</p>}{children}</main>
        <footer className="app-footer"><span>TrainMesh · your training, clearly connected</span><span>{isDemoMode ? "Preview only · no Garmin account access" : "Garmin Personal API · private FIT imports"}</span></footer>
      </div>
      <AiChatSidebar isOpen={chatOpen} isDocked={isChatDocked} onClose={closeChat} />
    </div>
  );
}
