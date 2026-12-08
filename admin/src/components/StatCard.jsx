export default function StatCard({ label, value, hint, Icon }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {Icon && <Icon size={18} weight="duotone" className="stat-icon" />}
      </div>
      <div className="stat-value">{typeof value === "number" ? value.toLocaleString() : value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}
