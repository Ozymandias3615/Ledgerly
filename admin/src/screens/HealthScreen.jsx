import { useEffect, useState } from "react";
import { ArrowSquareOut, Bell, Buildings, CheckCircle, Devices, Users, WarningCircle, XCircle } from "@phosphor-icons/react";
import api from "../lib/api";
import { plural } from "../lib/format";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";

function formatRelative(iso) {
  if (!iso) return "—";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

const levelColor = {
  fatal: "--destructive-text",
  error: "--destructive-text",
  warning: "--amber",
  info: "--primary-text",
};

function SentryIssues() {
  const [issues, setIssues] = useState(null);
  const [error, setError] = useState("");
  const [resolvingId, setResolvingId] = useState(null);
  const [resolveError, setResolveError] = useState("");

  useEffect(() => {
    api.get("/admin/sentry/issues")
      .then(({ data }) => setIssues(data))
      .catch((err) => setError(err.response?.data?.detail || "Failed to load Sentry issues"));
  }, []);

  const resolveIssue = (issueId) => {
    setResolvingId(issueId);
    setResolveError("");
    api.post(`/admin/sentry/issues/${issueId}/resolve`)
      .then(() => setIssues((prev) => prev.filter((i) => i.id !== issueId)))
      .catch((err) => setResolveError(err.response?.data?.detail || "Failed to resolve issue"))
      .finally(() => setResolvingId(null));
  };

  return (
    <div className="card card-pad">
      <h2 className="card-title">Recent errors</h2>
      <p className="card-note">Unresolved backend errors from the last 14 days</p>
      {resolveError && <p className="error-text" role="alert">{resolveError}</p>}
      {error ? (
        <p className="error-text">{error}</p>
      ) : !issues ? (
        <p className="muted">Loading...</p>
      ) : issues.length === 0 ? (
        <p className="muted">No unresolved errors.</p>
      ) : issues.map((issue) => (
        <div key={issue.id} className="issue">
          <div className="inline" style={{ alignItems: "flex-start" }}>
            <WarningCircle size={17} weight="fill" style={{ flexShrink: 0, marginTop: 2, color: `hsl(var(${levelColor[issue.level] || "--muted-foreground"}))` }} />
            <div>
              <a href={issue.permalink} target="_blank" rel="noreferrer">{issue.title} <ArrowSquareOut size={12} /></a>
              <div className="muted small">
                {issue.culprit && `${issue.culprit} · `}{issue.count}× · last seen {formatRelative(issue.last_seen)}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" disabled={resolvingId === issue.id} onClick={() => resolveIssue(issue.id)}>
            {resolvingId === issue.id ? "Resolving…" : "Resolve"}
          </button>
        </div>
      ))}
    </div>
  );
}

function ConfigRow({ label, ok }) {
  return (
    <div className="list-row">
      <span>{label}</span>
      {ok ? (
        <span className="badge badge-green"><CheckCircle size={14} weight="fill" /> Configured</span>
      ) : (
        <span className="badge badge-red"><XCircle size={14} weight="fill" /> Missing</span>
      )}
    </div>
  );
}

const INTEGRATIONS = [
  { key: "sentry_configured", label: "Sentry error monitoring" },
  { key: "sentry_api_configured", label: "Sentry API (recent errors list)" },
  { key: "groq_shared_key_configured", label: "Shared Groq AI key" },
  { key: "vapid_configured", label: "Web Push (VAPID keys)" },
];

export default function HealthScreen() {
  const [health, setHealth] = useState(null);
  const [debugStatus, setDebugStatus] = useState("");

  useEffect(() => {
    api.get("/admin/health").then(({ data }) => setHealth(data));
  }, []);

  const sendTestError = () => {
    setDebugStatus("Sending...");
    api.get("/admin/sentry-debug")
      .then(() => setDebugStatus("Sent — should show up in Sentry within a minute."))
      .catch((err) => setDebugStatus(err.response?.data?.detail || "Failed to reach the debug endpoint."));
  };

  const missing = health ? INTEGRATIONS.filter((i) => !health[i.key]) : [];

  return (
    <div>
      <PageHeader title="System health" subtitle="Usage, integrations and recent errors" />

      {!health ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          <div className={`notice${missing.length ? " warn" : ""}`}>
            {missing.length ? <WarningCircle size={20} weight="fill" /> : <CheckCircle size={20} weight="fill" />}
            <div>
              <strong>{missing.length ? `${plural(missing.length, "integration")} missing` : "All integrations configured"}</strong>
              {missing.length > 0 && <div>{missing.map((i) => i.label).join(", ")}</div>}
            </div>
          </div>

          <div className="stat-grid">
            <StatCard label="Users" value={health.total_users} Icon={Users} />
            <StatCard label="Businesses" value={health.total_businesses} Icon={Buildings} />
            <StatCard label="Active sessions" value={health.active_sessions} hint={`${plural(health.active_users_7d ?? 0, "user")} active in the last 7 days`} Icon={Devices} />
            <StatCard label="Push subscriptions" value={health.push_subscriptions} hint={plural(health.push_subscribed_users, "user")} Icon={Bell} />
          </div>

          <div className="stack">
            <div className="two-col">
              <div className="card card-pad">
                <h2 className="card-title">Integrations</h2>
                {INTEGRATIONS.map((i) => <ConfigRow key={i.key} label={i.label} ok={health[i.key]} />)}
                {health.sentry_configured && (
                  <div className="row-between" style={{ marginTop: "0.75rem" }}>
                    <button type="button" className="btn btn-outline" onClick={sendTestError}>Send test error</button>
                    {debugStatus && <span className="muted small">{debugStatus}</span>}
                  </div>
                )}
              </div>
              <div className="card card-pad">
                <h2 className="card-title">Shared AI usage today</h2>
                <div className="stat-value">{plural(health.ai_shared_usage_today, "call")}</div>
                <div className="stat-hint">Each business can make {health.ai_shared_daily_limit} a day</div>
                {health.businesses_at_ai_cap_today.length > 0 && (
                  <div className="notice warn" style={{ margin: "1rem 0 0" }}>
                    <WarningCircle size={20} weight="fill" />
                    <div>
                      <strong>At today's limit</strong>
                      <div>{health.businesses_at_ai_cap_today.join(", ")}. You can reset a business's quota from Businesses.</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            {health.sentry_api_configured && <SentryIssues />}
          </div>
        </>
      )}
    </div>
  );
}
