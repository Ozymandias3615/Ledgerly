import { useEffect, useState } from "react";
import { ArrowClockwise, Buildings, CaretDown, CaretRight, Crown, FileText, MagnifyingGlass, Receipt, Users, X } from "@phosphor-icons/react";
import api from "../lib/api";
import { toast } from "../lib/toast";
import { formatDate, plural, rowProps } from "../lib/format";
import Avatar from "../components/Avatar";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import Modal from "../components/Modal";
import ConfirmModal from "../components/ConfirmModal";

const INVOICE_TONES = { paid: "badge-green", overdue: "badge-red", sent: "badge-blue" };
const INVITE_TONES = { pending: "badge-amber", used: "badge-green" };

function TransactionRow({ t }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="list-row list-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="inline">
          {open ? <CaretDown size={12} /> : <CaretRight size={12} />} <span className="truncate">{t.description || t.category}</span>
        </span>
        <span className={t.type === "income" ? "income" : "expense"}>
          {t.type === "income" ? "+" : "-"}{t.amount.toFixed(2)} {t.currency}
        </span>
      </button>
      {open && (
        <div className="list-detail">
          <div>Category: {t.category}</div>
          <div>Date: {t.date}</div>
          {t.tax_amount > 0 && <div>Tax: {t.tax_amount.toFixed(2)} {t.currency}</div>}
          {t.vendor_id && <div>Vendor ID: {t.vendor_id}</div>}
          {t.invoice_id && <div>Linked invoice ID: {t.invoice_id}</div>}
          {t.has_receipt && <div>Has receipt image</div>}
          <div>Created: {formatDate(t.created_at)}</div>
        </div>
      )}
    </div>
  );
}

function InvoiceRow({ inv }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="list-row list-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="inline">
          {open ? <CaretDown size={12} /> : <CaretRight size={12} />} <span className="truncate">{inv.invoice_number} · {inv.client_name}</span>
        </span>
        <span className={`badge cap ${INVOICE_TONES[inv.status] || ""}`}>{inv.status}</span>
      </button>
      {open && (
        <div className="list-detail">
          <div>Issued {inv.issue_date} · Due {inv.due_date}</div>
          <div>Subtotal {inv.subtotal?.toFixed(2)} + tax {inv.tax?.toFixed(2)} = total {inv.total?.toFixed(2)} {inv.currency}</div>
          {inv.client_email && <div>Client email: {inv.client_email}</div>}
          {inv.notes && <div>Notes: {inv.notes}</div>}
          <div style={{ marginTop: "0.35rem" }}>
            {inv.items?.map((it, i) => (
              <div key={i}>{it.quantity} × {it.description} @ {it.unit_price.toFixed(2)}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function inviteStatus(inv) {
  if (inv.redeemed_at) return "used";
  if (new Date(inv.expires_at) < new Date()) return "expired";
  return "pending";
}

function BusinessDetailModal({ businessId, onClose }) {
  const [detail, setDetail] = useState(null);
  const [pendingOwner, setPendingOwner] = useState(null);

  const load = () => {
    api.get(`/admin/businesses/${businessId}`).then(({ data }) => setDetail(data));
  };
  useEffect(load, [businessId]);

  const resetAiQuota = async () => {
    try {
      await api.post(`/admin/businesses/${businessId}/reset-ai-quota`);
      toast.success("AI quota reset for today");
    } catch {
      toast.error("Failed to reset quota");
    }
  };

  const confirmTransfer = async () => {
    const target = pendingOwner;
    setPendingOwner(null);
    try {
      await api.post(`/admin/businesses/${businessId}/transfer-ownership`, { new_owner_user_id: target.user_id });
      toast.success(`${target.name || target.email} is now the owner`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to transfer ownership");
    }
  };

  const revokeInvite = async (code) => {
    try {
      await api.delete(`/admin/invites/${code}`);
      toast.success("Invite revoked");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to revoke invite");
    }
  };

  return (
    <Modal title="Business details" onClose={onClose} variant="panel">
      {!detail ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          <div className="panel-hero">
            <Avatar name={detail.business.name} square size="lg" />
            <div className="truncate">
              <div className="panel-hero-name truncate">{detail.business.name}</div>
              <div className="muted">Created {formatDate(detail.business.created_at)}</div>
            </div>
          </div>
          <dl className="facts">
            <div><dt>Currency</dt><dd>{detail.business.currency}</dd></div>
            <div><dt>Inventory items</dt><dd>{detail.inventory.length.toLocaleString()}</dd></div>
            <div><dt>Employees</dt><dd>{detail.employees.length.toLocaleString()}</dd></div>
          </dl>

          <div className="modal-section">
            <div className="modal-section-label">Members</div>
            {detail.members.map((m) => (
              <div key={m.membership_id} className="list-row">
                <span>{m.name || m.email || m.user_id}</span>
                <span className="inline">
                  <span className={`badge cap ${m.role === "owner" ? "badge-blue" : ""}`}>{m.role}</span>
                  {m.role !== "owner" && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setPendingOwner(m)}>
                      <Crown size={13} /> Make owner
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Recent transactions <span className="muted">{detail.counts.transactions.toLocaleString()} total</span></div>
            <div>
              {detail.recent_transactions.length === 0 ? (
                <p className="muted">None yet.</p>
              ) : detail.recent_transactions.slice(0, 10).map((t) => <TransactionRow key={t.id} t={t} />)}
            </div>
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Recent invoices <span className="muted">{detail.counts.invoices.toLocaleString()} total</span></div>
            <div>
              {detail.recent_invoices.length === 0 ? (
                <p className="muted">None yet.</p>
              ) : detail.recent_invoices.slice(0, 10).map((inv) => <InvoiceRow key={inv.id} inv={inv} />)}
            </div>
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Invites</div>
            {detail.invites.length === 0 ? (
              <p className="muted">No invites.</p>
            ) : detail.invites.map((inv) => {
              const status = inviteStatus(inv);
              return (
                <div key={inv.invite_id} className="list-row">
                  <span>{inv.code} <span className="muted">· {inv.role}</span></span>
                  <span className="inline">
                    <span className={`badge cap ${INVITE_TONES[status] || ""}`}>{status}</span>
                    {status === "pending" && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => revokeInvite(inv.code)}>
                        <X size={13} /> Revoke
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="modal-section">
            <div className="modal-section-label">Manage business</div>
            <div className="action-row">
              <div>
                <div className="action-title">AI quota</div>
                <div className="muted small">Clears today's shared AI usage</div>
              </div>
              <button type="button" className="btn btn-outline" onClick={resetAiQuota}><ArrowClockwise size={15} /> Reset AI quota</button>
            </div>
          </div>
        </>
      )}
      {pendingOwner && (
        <ConfirmModal
          title={`Make ${pendingOwner.name || pendingOwner.email} the owner?`}
          description="The current owner is demoted to admin. This changes who has full control of the business."
          confirmLabel="Transfer ownership"
          onConfirm={confirmTransfer}
          onClose={() => setPendingOwner(null)}
        />
      )}
    </Modal>
  );
}

export default function BusinessesScreen() {
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api.get("/admin/businesses").then(({ data }) => {
      setBusinesses(data.businesses);
      setLoading(false);
    });
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = businesses.filter((b) => !q || [b.name, b.owner?.name, b.owner?.email].some((v) => v?.toLowerCase().includes(q)));
  const total = (key) => (loading ? "–" : businesses.reduce((sum, b) => sum + (b[key] || 0), 0));

  return (
    <div>
      <PageHeader title="Businesses" subtitle="Every business set up in Ledgerly" />

      <div className="stat-grid">
        <StatCard label="Businesses" value={loading ? "–" : businesses.length} Icon={Buildings} />
        <StatCard label="Members" value={total("member_count")} Icon={Users} />
        <StatCard label="Transactions" value={total("transaction_count")} Icon={Receipt} />
        <StatCard label="Invoices" value={total("invoice_count")} Icon={FileText} />
      </div>

      <div className="card">
        <div className="toolbar">
          <span className="muted">{loading ? "Loading..." : plural(filtered.length, "business", "businesses")}</span>
          <div className="toolbar-group">
            <div className="search-wrap">
              <MagnifyingGlass size={16} className="search-icon" />
              <input className="input" aria-label="Search businesses" placeholder="Search business or owner" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Business</th><th className="num">Members</th><th className="num">Transactions</th><th className="num">Invoices</th><th>Created</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="empty-row">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="empty-row">{businesses.length ? "No businesses match this search." : "No businesses yet."}</td></tr>
              ) : filtered.map((b) => (
                <tr key={b.business_id} {...rowProps(() => setSelected(b.business_id))}>
                  <td>
                    <div className="identity">
                      <Avatar name={b.name} square />
                      <div className="truncate">
                        <div className="identity-name truncate">{b.name}</div>
                        <div className="identity-sub truncate">{b.owner?.name || "No owner"}</div>
                      </div>
                    </div>
                  </td>
                  <td className="num">{b.member_count.toLocaleString()}</td>
                  <td className="num">{b.transaction_count.toLocaleString()}</td>
                  <td className="num">{b.invoice_count.toLocaleString()}</td>
                  <td className="muted">{formatDate(b.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && <BusinessDetailModal businessId={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
