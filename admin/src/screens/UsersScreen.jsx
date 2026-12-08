import { useEffect, useState } from "react";
import { ArrowsClockwise, GoogleLogo, Key, MagnifyingGlass, Pulse, SignOut, Trash, UserPlus, Users, CalendarCheck } from "@phosphor-icons/react";
import api from "../lib/api";
import { toast } from "../lib/toast";
import { daysAgo, formatDate, formatRelative, plural, rowProps } from "../lib/format";
import Avatar from "../components/Avatar";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import Modal from "../components/Modal";
import ConfirmModal from "../components/ConfirmModal";
import ResetPasswordResultModal from "../components/ResetPasswordResultModal";

const within = (iso, days) => Boolean(iso) && daysAgo(iso) < days;

function SignInMethod({ provider }) {
  const isGoogle = /google|firebase/i.test(provider || "");
  return (
    <span className="inline muted">
      {isGoogle ? <GoogleLogo size={15} weight="bold" /> : <Key size={15} />}
      {isGoogle ? "Google" : provider ? provider[0].toUpperCase() + provider.slice(1) : "Unknown"}
    </span>
  );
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
      refreshDetail();
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update account");
    }
  };

  const refreshDetail = () =>
    api.get(`/admin/users/${userId}`).then(({ data }) => setDetail(data)).catch(() => {});

  const confirmRevoke = async () => {
    setPendingRevoke(false);
    try {
      await api.post(`/admin/users/${userId}/revoke-sessions`);
      toast.success("Signed out of every device");
      refreshDetail();
    } catch {
      toast.error("Failed to revoke sessions");
    }
  };

  const confirmReset = async () => {
    setPendingReset(false);
    try {
      const { data } = await api.post(`/admin/users/${userId}/reset-password`);
      setResetPassword(data.temporary_password);
      refreshDetail();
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
    <Modal title="User details" onClose={onClose} variant="panel">
      {!detail ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          <div className="panel-hero">
            <Avatar name={detail.user.name || detail.user.email} size="lg" />
            <div className="truncate">
              <div className="panel-hero-name truncate">{detail.user.name || detail.user.email}</div>
              <SignInMethod provider={detail.user.auth_provider} />
            </div>
          </div>
          <dl className="facts">
            <div><dt>Joined</dt><dd>{formatDate(detail.user.created_at)}</dd></div>
            <div><dt>Last login</dt><dd>{formatRelative(detail.user.last_login_at, "Not recorded yet")}</dd></div>
            <div><dt>Last active</dt><dd>{formatRelative(detail.last_active)}</dd></div>
          </dl>

          <form className="modal-section" onSubmit={(e) => { e.preventDefault(); saveDetails(); }}>
            <div className="field">
              <label className="field-label" htmlFor="user-name">Name</label>
              <input id="user-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <label className="field-label" htmlFor="user-email">Email</label>
            <div className="field-row">
              <input id="user-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button type="submit" className="btn btn-outline" disabled={name === (detail.user.name || "") && email === (detail.user.email || "")}>Save</button>
            </div>
          </form>

          <div className="modal-section">
            <div className="modal-section-label">Businesses</div>
            {detail.memberships.length === 0 ? (
              <p className="muted">No business memberships.</p>
            ) : (
              detail.memberships.map((m) => (
                <div key={m.membership_id} className="list-row">
                  <span>{m.business_name || m.business_id}</span>
                  <span className="badge cap">{m.role}</span>
                </div>
              ))
            )}
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Ledgerly Personal</div>
            <dl className="facts four">
              <div><dt>Transactions</dt><dd>{detail.personal_counts.transactions}</dd></div>
              <div><dt>Budgets</dt><dd>{detail.personal_counts.budgets}</dd></div>
              <div><dt>Bills</dt><dd>{detail.personal_counts.bills}</dd></div>
              <div><dt>Goals</dt><dd>{detail.personal_counts.goals}</dd></div>
            </dl>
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
                  <span className="muted small">{loginStatus(l)}</span>
                </div>
              ))
            )}
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Manage account</div>
            <div className="action-row">
              <div>
                <div className="action-title">Sessions</div>
                <div className="muted small">{plural(detail.active_sessions, "active session")}</div>
              </div>
              <button type="button" className="btn btn-outline" onClick={() => setPendingRevoke(true)}><SignOut size={15} /> Revoke all sessions</button>
            </div>
            <div className="action-row">
              <div>
                <div className="action-title">Password</div>
                <div className="muted small">Set a temporary one if they're locked out</div>
              </div>
              <button type="button" className="btn btn-outline" onClick={() => setPendingReset(true)}><Key size={15} /> Reset password</button>
            </div>
            <div className="action-row">
              <div>
                <div className="action-title">Delete account</div>
                <div className="muted small">Permanent, including their data</div>
              </div>
              <button type="button" className="btn btn-destructive" onClick={() => setPendingDelete(true)}><Trash size={15} /> Delete</button>
            </div>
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
      <PageHeader title="Users" subtitle="Everyone with a Ledgerly account" />

      <div className="stat-grid">
        <StatCard label="Accounts" value={loading ? "–" : users.length} Icon={Users} />
        <StatCard label="Active today" value={loading ? "–" : users.filter((u) => within(u.last_active, 1)).length} Icon={Pulse} />
        <StatCard label="Active in the last 7 days" value={loading ? "–" : users.filter((u) => within(u.last_active, 7)).length} Icon={CalendarCheck} />
        <StatCard label="Joined in the last 30 days" value={loading ? "–" : users.filter((u) => within(u.created_at, 30)).length} Icon={UserPlus} />
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="filter-tabs">
            {PRODUCT_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`filter-tab${productFilter === f.key ? " active" : ""}`}
                aria-pressed={productFilter === f.key}
                onClick={() => setProductFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="toolbar-group">
            <div className="search-wrap">
              <MagnifyingGlass size={16} className="search-icon" />
              <input className="input" aria-label="Search users" placeholder="Search name, email or business" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <button type="button" className="btn btn-outline" onClick={load} disabled={loading} title="Refresh" aria-label="Refresh" data-testid="users-refresh-button">
              <ArrowsClockwise size={16} className={loading ? "spin" : undefined} />
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>User</th><th>Uses</th><th>Sign-in</th><th>Joined</th><th>Last login</th><th>Last active</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="empty-row">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="empty-row">No users match this search.</td></tr>
              ) : filtered.map((u) => (
                <tr key={u.user_id} {...rowProps(() => setSelected(u.user_id))}>
                  <td>
                    <div className="identity">
                      <Avatar name={u.name || u.email} />
                      <div className="truncate">
                        <div className="identity-name truncate">{u.name || "—"}</div>
                        <div className="identity-sub truncate">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="inline">
                      {u.has_business && <span className="badge badge-blue" title={u.business_name || undefined}><span className="truncate" style={{ maxWidth: "8rem" }}>{u.business_name || "Business"}</span></span>}
                      {u.has_personal && <span className="badge">Personal</span>}
                    </span>
                  </td>
                  <td><SignInMethod provider={u.auth_provider} /></td>
                  <td className="muted">{formatDate(u.created_at)}</td>
                  <td className="muted">{formatRelative(u.last_login_at, "—")}</td>
                  <td><span className="inline"><span className={`dot${within(u.last_active, 7) ? " on" : ""}`} />{formatRelative(u.last_active)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && <UserDetailModal userId={selected} onClose={() => setSelected(null)} onChanged={load} />}
    </div>
  );
}
