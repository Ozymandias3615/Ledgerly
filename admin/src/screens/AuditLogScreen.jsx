import { useEffect, useState } from "react";
import api from "../lib/api";
import { formatDateTime } from "../lib/format";
import PageHeader from "../components/PageHeader";

const actionLabels = {
  set_own_password: "Set own password",
  update_user: "Updated user",
  revoke_sessions: "Revoked sessions",
  reset_password: "Reset password",
  delete_user: "Deleted account",
  reset_ai_quota: "Reset AI quota",
  transfer_ownership: "Transferred ownership",
  revoke_invite: "Revoked invite",
  resolve_support_thread: "Resolved support thread",
};

const actionTones = {
  delete_user: "badge-red",
  reset_password: "badge-amber",
  revoke_sessions: "badge-amber",
  revoke_invite: "badge-amber",
  transfer_ownership: "badge-amber",
};

function describeDetails(entry) {
  const d = entry.details || {};
  switch (entry.action) {
    case "update_user":
      return `name: ${d.name}${d.email ? `, email: ${d.email}` : ""}`;
    case "revoke_sessions":
      return `${d.revoked} session(s)`;
    case "transfer_ownership":
      return `new owner: ${d.new_owner_email || d.new_owner_user_id}`;
    case "revoke_invite":
      return `role: ${d.role}`;
    default:
      return "";
  }
}

export default function AuditLogScreen() {
  const [entries, setEntries] = useState(null);

  useEffect(() => {
    api.get("/admin/audit-log").then(({ data }) => setEntries(data.entries));
  }, []);

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Changes made from this admin app" />

      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th><th>Details</th></tr>
          </thead>
          <tbody>
            {!entries ? (
              <tr><td colSpan={5} className="empty-row">Loading...</td></tr>
            ) : entries.length === 0 ? (
              <tr><td colSpan={5} className="empty-row">No admin actions recorded yet.</td></tr>
            ) : entries.map((e) => (
              <tr key={e.id}>
                <td className="muted">{formatDateTime(e.timestamp)}</td>
                <td>{e.admin_name || e.admin_email}</td>
                <td><span className={`badge ${actionTones[e.action] || ""}`}>{actionLabels[e.action] || e.action}</span></td>
                <td className="wrap">{e.target_label || e.target_id}</td>
                <td className="wrap muted">{describeDetails(e)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
