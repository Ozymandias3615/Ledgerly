import { useState } from "react";
import { Bell, Megaphone } from "@phosphor-icons/react";
import api from "../lib/api";
import { toast } from "../lib/toast";
import PageHeader from "../components/PageHeader";
import ConfirmModal from "../components/ConfirmModal";

export default function BroadcastScreen() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [pendingSend, setPendingSend] = useState(false);
  const [sending, setSending] = useState(false);

  const confirmSend = async () => {
    setPendingSend(false);
    setSending(true);
    try {
      const { data } = await api.post("/admin/broadcast", { title, message, link: link || null });
      toast.success(`Sent to ${data.businesses_notified} business(es), ${data.users_notified} account(s), ${data.push_sent} push notification(s)`);
      setTitle("");
      setMessage("");
      setLink("");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to send broadcast");
    } finally {
      setSending(false);
    }
  };

  const canSend = title.trim().length > 0;

  return (
    <div>
      <PageHeader title="Broadcast" subtitle="Send an announcement to every user's notifications, and to devices with push turned on" />

      <div className="two-col">
      <div className="card card-pad">
        <label className="field-label" htmlFor="broadcast-title">Title</label>
        <input
          id="broadcast-title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Scheduled maintenance tonight"
          maxLength={200}
          style={{ marginBottom: "0.75rem" }}
        />
        <label className="field-label" htmlFor="broadcast-message">Message (optional)</label>
        <textarea
          id="broadcast-message"
          className="input"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="More detail, if useful"
          maxLength={1000}
          rows={4}
          style={{ marginBottom: "0.75rem" }}
        />
        <label className="field-label" htmlFor="broadcast-link">Link (optional)</label>
        <input
          id="broadcast-link"
          className="input"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="/settings"
          style={{ marginBottom: "1rem" }}
        />
        <button className="btn btn-primary" disabled={!canSend || sending} onClick={() => setPendingSend(true)}>
          <Megaphone size={14} /> {sending ? "Sending…" : "Send broadcast"}
        </button>
      </div>

      <div className="card card-pad">
        <h2 className="card-title">Preview</h2>
        <p className="card-note">Roughly how it will look in their notifications</p>
        <div className="preview-stage">
          <div className="preview-item">
            <Bell size={20} weight="duotone" />
            <div>
              <strong className={title.trim() ? undefined : "muted"}>{title.trim() || "Your title"}</strong>
              {message.trim() && <div className="muted">{message.trim()}</div>}
              <div className="muted small">Just now</div>
            </div>
          </div>
        </div>
      </div>
      </div>

      {pendingSend && (
        <ConfirmModal
          title="Send this to every user?"
          description={`"${title}" will appear in every business's and every personal account's notification bell right away. This can't be recalled once sent.`}
          confirmLabel="Send broadcast"
          onConfirm={confirmSend}
          onClose={() => setPendingSend(false)}
        />
      )}
    </div>
  );
}
