import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowsClockwise, Buildings, ChartBar, ChatCircleText, ClockCounterClockwise, Heartbeat, Key, Megaphone, SignOut, Users,
} from "@phosphor-icons/react";
import { getUser } from "../lib/auth";
import api, { signOutSession } from "../lib/api";
import Avatar from "./Avatar";
import Toaster from "./Toaster";
import SetPasswordModal from "./SetPasswordModal";

const navGroups = [
  { label: "Accounts", items: [
    { to: "/users", label: "Users", Icon: Users },
    { to: "/businesses", label: "Businesses", Icon: Buildings },
  ] },
  { label: "Messages", items: [
    { to: "/support", label: "Support", Icon: ChatCircleText },
    { to: "/broadcast", label: "Broadcast", Icon: Megaphone },
  ] },
  { label: "Platform", items: [
    { to: "/growth", label: "Growth", Icon: ChartBar },
    { to: "/health", label: "System health", Icon: Heartbeat },
    { to: "/audit-log", label: "Audit log", Icon: ClockCounterClockwise },
  ] },
];

const SUPPORT_POLL_MS = 30000;

export default function AdminShell({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navRef = useRef(null);
  const user = getUser();
  const [showSetPassword, setShowSetPassword] = useState(false);
  const [unreadSupport, setUnreadSupport] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const refreshApp = () => {
    setRefreshing(true);
    window.location.reload();
  };

  useEffect(() => {
    const checkUnread = () => {
      api.get("/admin/support/threads")
        .then(({ data }) => setUnreadSupport(data.filter((t) => t.unread_by_admin).length))
        .catch(() => {});
    };
    checkUnread();
    const id = setInterval(checkUnread, SUPPORT_POLL_MS);
    return () => clearInterval(id);
  }, []);

  // On small screens the menu scrolls sideways, so keep the current page in view.
  useEffect(() => {
    navRef.current?.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  const signOut = () => {
    signOutSession();
    navigate("/login");
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="/icon-192.png" alt="" className="brand-mark" />
          <div className="brand-name">Ledgerly <span>Admin</span></div>
        </div>

        <nav className="nav" aria-label="Main" ref={navRef}>
          {navGroups.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-label">{group.label}</div>
              {group.items.map(({ to, label, Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => `nav-item${isActive ? " active" : ""}`} data-testid={`nav-${to.slice(1)}`}>
                  <Icon size={18} weight="duotone" />
                  {label}
                  {to === "/support" && unreadSupport > 0 && (
                    <span className="nav-count" aria-label={`${unreadSupport} unread`}>{unreadSupport}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="account">
          <div className="account-who">
            <Avatar name={user?.name || user?.email} />
            <div className="truncate">
              <div className="account-name truncate">{user?.name}</div>
              <div className="account-email truncate">{user?.email}</div>
            </div>
          </div>
          <div className="account-actions">
            <button type="button" onClick={refreshApp} disabled={refreshing} title="Reload" aria-label="Reload"><ArrowsClockwise size={17} className={refreshing ? "spin" : undefined} /></button>
            <button type="button" onClick={() => setShowSetPassword(true)} title="Set password" aria-label="Set password"><Key size={17} /></button>
            <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out" data-testid="sign-out-button"><SignOut size={17} /></button>
          </div>
        </div>
      </aside>

      <main className="main"><div className="container">{children}</div></main>
      <Toaster />
      {showSetPassword && <SetPasswordModal onClose={() => setShowSetPassword(false)} />}
    </div>
  );
}
