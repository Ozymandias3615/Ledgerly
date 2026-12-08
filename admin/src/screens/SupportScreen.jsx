import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ChatCircleText, CheckCircle, PaperPlaneTilt, Paperclip, File as FileIcon, X } from "@phosphor-icons/react";
import api from "../lib/api";
import { toast } from "../lib/toast";
import Avatar from "../components/Avatar";
import PageHeader from "../components/PageHeader";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_TYPES = [
  "image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf",
  "video/mp4", "video/webm", "video/quicktime",
];

function timeLabel(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function Attachment({ message, onPreview }) {
  if (!message.attachment_data) return null;
  const src = `data:${message.attachment_content_type};base64,${message.attachment_data}`;
  const isImage = message.attachment_content_type?.startsWith("image/");
  const isVideo = message.attachment_content_type?.startsWith("video/");
  return (
    <div style={{ marginTop: message.body ? "0.5rem" : 0 }}>
      {isImage ? (
        <button
          type="button"
          onClick={() => onPreview({ src, type: "image", filename: message.attachment_filename })}
          style={{ padding: 0, border: "none", background: "none", cursor: "zoom-in", display: "block" }}
        >
          <img src={src} alt={message.attachment_filename} style={{ maxWidth: "100%", maxHeight: "12rem", borderRadius: "0.4rem", border: "1px solid hsl(var(--border))" }} />
        </button>
      ) : isVideo ? (
        <button
          type="button"
          onClick={() => onPreview({ src, type: "video", filename: message.attachment_filename })}
          style={{ padding: 0, border: "none", background: "none", cursor: "zoom-in", display: "block" }}
        >
          <video src={src} muted style={{ maxWidth: "100%", maxHeight: "12rem", borderRadius: "0.4rem", border: "1px solid hsl(var(--border))" }} />
        </button>
      ) : (
        <a
          href={src}
          download={message.attachment_filename}
          style={{ display: "flex", alignItems: "center", gap: "0.4rem", borderRadius: "0.4rem", border: "1px solid hsl(var(--border))", background: "hsl(var(--background))", padding: "0.4rem 0.6rem", fontSize: "0.75rem", textDecoration: "none", color: "hsl(var(--foreground))" }}
        >
          <FileIcon size={16} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{message.attachment_filename}</span>
        </a>
      )}
    </div>
  );
}

function PreviewLightbox({ preview, onClose }) {
  if (!preview) return null;
  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem" }}
    >
      <button type="button" aria-label="Close preview" onClick={onClose} style={{ position: "absolute", top: "1rem", right: "1rem", background: "none", border: "none", color: "rgba(255,255,255,0.8)", cursor: "pointer" }}>
        <X size={28} />
      </button>
      {preview.type === "image" ? (
        <img src={preview.src} alt={preview.filename} style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: "0.4rem" }} onClick={(e) => e.stopPropagation()} />
      ) : (
        <video src={preview.src} controls autoPlay style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: "0.4rem" }} onClick={(e) => e.stopPropagation()} />
      )}
    </div>
  );
}

function ThreadRow({ thread, active, onClick }) {
  const last = thread.last_message;
  const name = thread.user_name || thread.user_email;
  return (
    <button
      type="button"
      className={`thread${active ? " active" : ""}${thread.unread_by_admin ? " is-unread" : ""}`}
      aria-current={active || undefined}
      title={thread.user_email}
      onClick={onClick}
    >
      <Avatar name={name} />
      <div className="thread-main">
        <div className="row-between">
          <span className="thread-name truncate">{name}</span>
          <span className="thread-time">{timeLabel(thread.updated_at)}</span>
        </div>
        <div className="row-between">
          <span className="thread-last truncate">
            {last ? `${last.sender === "admin" ? "You: " : ""}${last.body || `📎 ${last.attachment_filename}`}` : thread.user_email}
          </span>
          {thread.unread_by_admin ? (
            <span className="dot unread" role="img" aria-label="Unread" />
          ) : thread.status === "resolved" ? (
            <CheckCircle size={15} weight="fill" style={{ color: "hsl(var(--success))", flexShrink: 0 }} aria-label="Resolved" />
          ) : null}
        </div>
      </div>
    </button>
  );
}

// The open conversation polls for new messages + the user's typing state;
// the list refreshes less often just to surface new conversations.
const MESSAGE_POLL_MS = 3000;
const THREAD_LIST_POLL_MS = 15000;
// The server shows "typing" for 6s after a ping, so pinging at most every
// 2.5s keeps the dots steady while the admin types without spamming it.
const TYPING_PING_MS = 2500;
// How close to the bottom still counts as "following along" - new messages
// only auto-scroll when you haven't scrolled up to read history.
const NEAR_BOTTOM_PX = 80;

function TypingBubble({ name }) {
  return (
    <div className="message" aria-live="polite">
      <div className="bubble" title={`${name} is typing`}>
        <span className="typing-dots" aria-label={`${name} is typing`}><span /><span /><span /></span>
      </div>
    </div>
  );
}

const STATUS_FILTERS = [
  { key: "open", label: "Open" },
  { key: "resolved", label: "Resolved" },
  { key: "all", label: "All" },
];

export default function SupportScreen() {
  const [threads, setThreads] = useState(null);
  const [threadsError, setThreadsError] = useState("");
  const [statusFilter, setStatusFilter] = useState("open");
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [preview, setPreview] = useState(null);
  const [hasUnseenBelow, setHasUnseenBelow] = useState(false);
  const fileInputRef = useRef(null);
  const listRef = useRef(null);
  const nearBottomRef = useRef(true);
  // Set right before messages are added so the layout effect below knows
  // whether to jump (opening a thread), follow (own send / already at the
  // bottom), or leave the scroll position alone.
  const scrollIntentRef = useRef(null);
  const selectedIdRef = useRef(null);
  const lastTypingPingRef = useRef(0);

  const loadThreads = (status = statusFilter, { quiet = false } = {}) => {
    if (!quiet) setThreadsError("");
    api.get("/admin/support/threads", { params: status === "all" ? {} : { status } })
      .then(({ data }) => {
        // Keep the open thread's dot cleared - it's being read right now.
        setThreads(data.map((t) => (t.thread_id === selectedIdRef.current ? { ...t, unread_by_admin: false } : t)));
      })
      .catch((err) => { if (!quiet) setThreadsError(err.response?.data?.detail || "Failed to load conversations"); });
  };
  useEffect(() => { loadThreads(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) loadThreads(statusFilter, { quiet: true }); }, THREAD_LIST_POLL_MS);
    return () => clearInterval(id);
  }, [statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll the open conversation for new messages + typing state. Only asks
  // for messages after the newest one we have, so attachments aren't
  // re-downloaded every few seconds.
  const lastCreatedAt = detail?.messages?.length ? detail.messages[detail.messages.length - 1].created_at : null;
  useEffect(() => {
    if (!selectedId || !detail) return undefined;
    const threadId = selectedId;
    const id = setInterval(() => {
      if (document.hidden) return;
      api.get(`/admin/support/threads/${threadId}/messages`, { params: lastCreatedAt ? { after: lastCreatedAt } : {} })
        .then(({ data }) => {
          if (selectedIdRef.current !== threadId) return;
          setDetail((prev) => {
            if (!prev) return prev;
            const known = new Set(prev.messages.map((m) => m.message_id));
            const fresh = data.messages.filter((m) => !known.has(m.message_id));
            if (fresh.length) scrollIntentRef.current = "follow";
            else if (data.thread.user_typing !== prev.thread.user_typing) scrollIntentRef.current = "follow-if-near";
            return { thread: { ...prev.thread, ...data.thread }, messages: fresh.length ? [...prev.messages, ...fresh] : prev.messages };
          });
        })
        .catch(() => {});
    }, MESSAGE_POLL_MS);
    return () => clearInterval(id);
  }, [selectedId, !!detail, lastCreatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = listRef.current;
    const intent = scrollIntentRef.current;
    scrollIntentRef.current = null;
    if (!el || !intent) return;
    if (intent === "jump" || intent === "own") {
      el.scrollTop = el.scrollHeight;
      nearBottomRef.current = true;
      setHasUnseenBelow(false);
    } else if (nearBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else if (intent === "follow") {
      setHasUnseenBelow(true);
    }
  }, [detail]);

  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (nearBottomRef.current) setHasUnseenBelow(false);
  };

  const scrollToBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setHasUnseenBelow(false);
  };

  const onBodyChange = (e) => {
    setBody(e.target.value);
    const now = Date.now();
    if (e.target.value.trim() && selectedId && now - lastTypingPingRef.current > TYPING_PING_MS) {
      lastTypingPingRef.current = now;
      api.post(`/admin/support/threads/${selectedId}/typing`).catch(() => {});
    }
  };

  const changeFilter = (status) => {
    setStatusFilter(status);
    setSelectedId(null);
    selectedIdRef.current = null;
    setDetail(null);
    loadThreads(status);
  };

  const closeThread = () => {
    setSelectedId(null);
    selectedIdRef.current = null;
    setDetail(null);
  };

  const openThread = (threadId) => {
    setSelectedId(threadId);
    selectedIdRef.current = threadId;
    setDetail(null);
    setDetailError("");
    setPendingAttachment(null);
    setHasUnseenBelow(false);
    api.get(`/admin/support/threads/${threadId}/messages`).then(({ data }) => {
      if (selectedIdRef.current !== threadId) return;
      scrollIntentRef.current = "jump";
      setDetail(data);
      // Clear this thread's unread dot in the list without a full reload.
      setThreads((prev) => prev.map((t) => (t.thread_id === threadId ? { ...t, unread_by_admin: false } : t)));
    }).catch((err) => setDetailError(err.response?.data?.detail || "Failed to load conversation"));
  };

  const pickFile = () => fileInputRef.current?.click();

  const onFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!ALLOWED_ATTACHMENT_TYPES.includes(file.type)) {
      toast.error("Attachments must be a PNG, JPEG, WEBP, GIF, PDF, MP4, WEBM, or MOV file");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error("Attachment must be smaller than 10MB");
      return;
    }
    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { data } = await api.post("/admin/support/attachments", formData);
      setPendingAttachment(data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to upload attachment");
    } finally {
      setUploadingAttachment(false);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    const text = body.trim();
    if ((!text && !pendingAttachment) || !selectedId) return;
    setSending(true);
    try {
      const payload = { body: text, ...(pendingAttachment || {}) };
      const { data } = await api.post(`/admin/support/threads/${selectedId}/messages`, payload);
      scrollIntentRef.current = "own";
      lastTypingPingRef.current = 0;
      setDetail((prev) => (prev.messages.some((m) => m.message_id === data.message_id) ? prev : { ...prev, messages: [...prev.messages, data] }));
      setBody("");
      setPendingAttachment(null);
      loadThreads();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  const resolve = async () => {
    if (!selectedId) return;
    try {
      await api.post(`/admin/support/threads/${selectedId}/resolve`);
      toast.success("Marked resolved");
      loadThreads();
      // Resolved threads drop out of the "Open" filter, so the detail pane
      // would otherwise keep showing a thread that's no longer in the list.
      if (statusFilter === "open") {
        setSelectedId(null);
        selectedIdRef.current = null;
        setDetail(null);
      } else {
        setDetail((prev) => (prev ? { ...prev, thread: { ...prev.thread, status: "resolved" } } : prev));
      }
    } catch {
      toast.error("Failed to resolve thread");
    }
  };

  return (
    <div>
      <PageHeader title="Support" subtitle="Conversations users start from inside the apps" />

      <div className={`card inbox${selectedId ? " has-selection" : ""}`}>
        <div className="inbox-list">
          <div className="inbox-filter">
            <div className="filter-tabs">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`filter-tab${statusFilter === f.key ? " active" : ""}`}
                  onClick={() => changeFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="inbox-scroll">
            {threadsError ? (
              <p className="inbox-note error-text">{threadsError}</p>
            ) : !threads ? (
              <p className="inbox-note">Loading...</p>
            ) : threads.length === 0 ? (
              <p className="inbox-note">No {statusFilter === "all" ? "" : statusFilter + " "}conversations.</p>
            ) : (
              threads.map((t) => (
                <ThreadRow key={t.thread_id} thread={t} active={t.thread_id === selectedId} onClick={() => openThread(t.thread_id)} />
              ))
            )}
          </div>
        </div>

        <div className="conversation">
          {!selectedId ? (
            <div className="empty-state"><ChatCircleText size={36} weight="duotone" />Choose a conversation to read and reply.</div>
          ) : detailError ? (
            <p className="inbox-note error-text">{detailError}</p>
          ) : !detail ? (
            <p className="inbox-note">Loading...</p>
          ) : (
            <>
              <div className="row-between conversation-head">
                <div className="identity">
                  <button type="button" className="icon-btn conversation-back" onClick={closeThread} aria-label="Back to conversations"><ArrowLeft size={18} /></button>
                  <div className="truncate">
                    <div className="thread-name truncate">{detail.thread.user_name || detail.thread.user_email}</div>
                    <div className="muted small truncate">{detail.thread.user_email}{detail.thread.subject ? ` · ${detail.thread.subject}` : ""}</div>
                  </div>
                </div>
                {detail.thread.status === "resolved" ? (
                  <span className="badge badge-green"><CheckCircle size={14} weight="fill" /> Resolved</span>
                ) : (
                  <button type="button" className="btn btn-outline" onClick={resolve}><CheckCircle size={15} /> Mark resolved</button>
                )}
              </div>

              <div className="messages-wrap">
              <div ref={listRef} onScroll={onListScroll} className="messages">
                {detail.messages.length === 0 ? (
                  <p className="muted">No messages yet.</p>
                ) : (
                  detail.messages.map((m) => (
                    <div key={m.message_id} className={`message${m.sender === "admin" ? " mine" : ""}`}>
                      <div className="message-meta">{m.sender === "user" ? detail.thread.user_name || detail.thread.user_email : m.sender_name} · {timeLabel(m.created_at)}</div>
                      <div className="bubble">
                        {m.body && <div className="bubble-text">{m.body}</div>}
                        <Attachment message={m} onPreview={setPreview} />
                      </div>
                    </div>
                  ))
                )}
                {detail.thread.user_typing && detail.thread.status !== "resolved" && (
                  <TypingBubble name={detail.thread.user_name || detail.thread.user_email} />
                )}
              </div>
              {hasUnseenBelow && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm messages-new"
                  onClick={scrollToBottom}
                >
                  <ArrowDown size={12} /> New messages
                </button>
              )}
              </div>

              <form onSubmit={send} className="composer">
                {pendingAttachment && (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", borderRadius: "0.4rem", border: "1px solid hsl(var(--border))", background: "hsl(var(--secondary))", padding: "0.35rem 0.6rem", fontSize: "0.75rem", marginBottom: "0.5rem" }}>
                    <FileIcon size={14} />
                    <span style={{ maxWidth: "12rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pendingAttachment.attachment_filename}</span>
                    <button type="button" aria-label="Remove attachment" onClick={() => setPendingAttachment(null)} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, display: "flex" }}>
                      <X size={14} />
                    </button>
                  </div>
                )}
                <div className="composer-row">
                  <input ref={fileInputRef} type="file" accept={ALLOWED_ATTACHMENT_TYPES.join(",")} style={{ display: "none" }} onChange={onFileSelected} />
                  <button type="button" className="btn btn-outline" onClick={pickFile} disabled={uploadingAttachment} title="Attach a file" aria-label="Attach a file">
                    <Paperclip size={16} />
                  </button>
                  <textarea
                    className="input"
                    value={body}
                    onChange={onBodyChange}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(e); } }}
                    placeholder="Reply..."
                    aria-label="Reply"
                    rows={1}
                    maxLength={4000}
                  />
                  <button type="submit" className="btn btn-primary" disabled={sending || uploadingAttachment || (!body.trim() && !pendingAttachment)}>
                    <PaperPlaneTilt size={14} /> Send
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
      <PreviewLightbox preview={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
