import { useEffect, useState } from "react";
import { ArrowsClockwise, Key, MagnifyingGlass, PencilSimple, SignOut, Trash } from "@phosphor-icons/react";
import api from "../lib/api";
import { toast } from "../lib/toast";
import Modal from "../components/Modal";
import ConfirmModal from "../components/ConfirmModal";
import ResetPasswordResultModal from "../components/ResetPasswordResultModal";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// Counts calendar days, so 11pm last night reads as "Yesterday", not "Today".
function formatRelative(iso, empty = "Never") {
  if (!iso) return empty;
  const then = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86400000);
  const time = then.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (days <= 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

const METHOD_LABELS = { password: "password", google: "Google" };

function loginStatus(login) {
  if (login.ended_at) return "Signed out";
  return `Active ${formatRelative(login.last_active_at)}`;
}

function UserDetailModal({ userId, onClose, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pendingDelete, setPendingDelete] = useState(false);
  const [pendingReset, setPendingReset] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState(false);
  const [resetPassword, setResetPassword] = useState(null);

  useEffect(() => {
    api.get(`/admin/users/${userId}`).then(({ data }) => {
      setDetail(data);
      setName(data.user.name || "");
      setEmail(data.user.email || "");
    });
  }, [userId]);

  const saveDetails = async () => {
    try {
      await api.put(`/admin/users/${userId}`, { name, email });
      toast.success("Account updated");
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update account");
    }
  };

  const refreshSessions = () =>
    api.get(`/admin/users/${userId}`).then(({ data }) => setDetail(data)).catch(() => {});

  const confirmRevoke = async () => {
    setPendingRevoke(false);
    try {
      await api.post(`/admin/users/${userId}/revoke-sessions`);
      toast.success("Signed out of every device");
      refreshSessions();
    } catch {
      toast.error("Failed to revoke sessions");
    }
  };

  const confirmReset = async () => {
    setPendingReset(false);
    try {
      const { data } = await api.post(`/admin/users/${userId}/reset-password`);
      setResetPassword(data.temporary_password);
      refreshSessions();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to reset password");
    }
  };

  const confirmDelete = async () => {
    setPendingDelete(false);
    try {
      await api.delete(`/admin/users/${userId}`);
      toast.success("Account deleted");
      onClose();
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to delete account");
    }
  };

  return (
    <Modal title="User detail" onClose={onClose}>
      {!detail ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          <label className="field-label">Name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: "0.75rem" }} />
          <label className="field-label">Email</label>
          <div className="field-row">
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn btn-outline" onClick={saveDetails}><PencilSimple size={14} /> Save</button>
          </div>
          <p className="muted" style={{ marginTop: "0.5rem", marginBottom: 0 }}>{detail.user.auth_provider} · Joined {formatDate(detail.user.created_at)}</p>
          <p className="muted" style={{ marginTop: "0.15rem", fontSize: "0.75rem" }}>
            Last login: {formatRelative(detail.user.last_login_at, "not recorded yet")} · Last active: {formatRelative(detail.last_active)}
          </p>

          <div className="modal-section">
            <div className="modal-section-label">Businesses</div>
            {detail.memberships.length === 0 ? (
              <p className="muted">No business memberships.</p>
            ) : (
              detail.memberships.map((m) => (
                <div key={m.membership_id} className="list-row">
                  <span>{m.business_name || m.business_id}</span>
                  <span className="badge">{m.role}</span>
                </div>
              ))
            )}
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Ledgerly Personal</div>
            <div className="stat-mini-grid">
              <div><div className="stat-mini-value">{detail.personal_counts.transactions}</div><div className="stat-mini-label">Txns</div></div>
              <div><div className="stat-mini-value">{detail.personal_counts.budgets}</div><div className="stat-mini-label">Budgets</div></div>
              <div><div className="stat-mini-value">{detail.personal_counts.bills}</div><div className="stat-mini-label">Bills</div></div>
              <div><div className="stat-mini-value">{detail.personal_counts.goals}</div><div className="stat-mini-label">Goals</div></div>
            </div>
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Recent logins</div>
            {!detail.recent_logins?.length ? (
              <p className="muted">None recorded yet.</p>
            ) : (
              detail.recent_logins.map((l) => (
                <div key={`${l.created_at}-${l.app}`} className="list-row">
                  <span>
                    {formatRelative(l.created_at)}
                    <span className="muted"> · {l.app}{METHOD_LABELS[l.method] ? `, ${METHOD_LABELS[l.method]}` : ""}</span>
                  </span>
                  <span className="muted" style={{ fontSize: "0.75rem" }}>{loginStatus(l)}</span>
                </div>
              ))
            )}
          </div>

          <div className="modal-section row-between">
            <span className="muted">{detail.active_sessions} active session(s)</span>
            <button className="btn btn-outline" onClick={() => setPendingRevoke(true)}><SignOut size={14} /> Revoke all sessions</button>
          </div>

          <div className="modal-section row-between">
            <span className="muted">Locked out? Set a temporary password for them.</span>
            <button className="btn btn-outline" onClick={() => setPendingReset(true)}><Key size={14} /> Reset password</button>
          </div>

          <div className="divider">
            <button className="btn btn-destructive" onClick={() => setPendingDelete(true)}><Trash size={14} /> Delete account</button>
          </div>
        </>
      )}
      {pendingRevoke && (
        <ConfirmModal
          title="Sign this user out everywhere?"
          description="They'll be signed out of every device and app, and will need to log in again. Their data isn't affected."
          confirmLabel="Sign out everywhere"
          onConfirm={confirmRevoke}
          onClose={() => setPendingRevoke(false)}
        />
      )}
      {pendingReset && (
        <ConfirmModal
          title="Reset this user's password?"
          description="Generates a new temporary password and signs them out of every active session. Use this when a user reports being locked out."
          confirmLabel="Reset password"
          destructive={false}
          onConfirm={confirmReset}
          onClose={() => setPendingReset(false)}
        />
      )}
      {resetPassword && (
        <ResetPasswordResultModal email={detail.user.email} password={resetPassword} onClose={() => setResetPassword(null)} />
      )}
      {pendingDelete && (
        <ConfirmModal
          title="Delete this account?"
          description="Permanently deletes the account and, if they solely own a business, that business's data too. This cannot be undone."
          confirmLabel="Delete account"
          onConfirm={confirmDelete}
          onClose={() => setPendingDelete(false)}
        />
      )}
    </Modal>
  );
}

const PRODUCT_FILTERS = [
  { key: "all", label: "All" },
  { key: "business", label: "Business" },
  { key: "personal", label: "Personal" },
];

export default function UsersScreen() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [productFilter, setProductFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  const load = () => {
    setLoading(true);
    api.get("/admin/users").then(({ data }) => {
      setUsers(data.users);
      setLoading(false);
    });
  };
  useEffect(load, []);

  const filtered = users.filter((u) => {
    if (productFilter === "business" && !u.has_business) return false;
    if (productFilter === "personal" && !u.has_personal) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return u.email?.toLowerCase().includes(q) || u.name?.toLowerCase().includes(q) || u.business_name?.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="page-header">
        <div className="eyebrow">Internal</div>
        <h1 className="page-title">Admin</h1>
        <p className="page-subtitle">Manage users and businesses, and check on system health</p>
      </div>

      <div className="toolbar">
        <span className="muted">{loading ? "Loading..." : `${filtered.length} of ${users.length} account(s)`}</span>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <div className="filter-tabs">
            {PRODUCT_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`filter-tab${productFilter === f.key ? " active" : ""}`}
                onClick={() => setProductFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="search-wrap">
            <MagnifyingGlass size={16} className="search-icon" />
            <input className="input" placeholder="Search by name, email, business" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={load}
            disabled={loading}
            title="Refresh"
            data-testid="users-refresh-button"
          >
            <ArrowsClockwise size={14} className={loading ? "spin" : undefined} />
          </button>
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th><th>Email</th><th>Business</th><th>Personal</th><th>Sign-in method</th><th>Joined</th><th>Last login</th><th>Last active</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="empty-row">Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="empty-row">No users found.</td></tr>
            ) : filtered.map((u) => (
              <tr key={u.user_id} className="clickable" onClick={() => setSelected(u.user_id)}>
                <td>{u.name || "—"}</td>
                <td className="muted">{u.email}</td>
                <td className="muted">{u.has_business ? (u.business_name || "Business") : "—"}</td>
                <td className="muted">{u.has_personal ? "✓ Personal" : "—"}</td>
                <td><span className="badge">{u.auth_provider || "unknown"}</span></td>
                <td className="muted">{formatDate(u.created_at)}</td>
                <td className="muted">{formatRelative(u.last_login_at, "—")}</td>
                <td className="muted">{formatRelative(u.last_active)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && <UserDetailModal userId={selected} onClose={() => setSelected(null)} onChanged={load} />}
    </div>
  );
}
