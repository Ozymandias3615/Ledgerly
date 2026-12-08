import { useEffect, useState } from "react";
import { ChartBar, Table } from "@phosphor-icons/react";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";

function formatShort(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const SERIES = [
  { key: "signups", label: "New signups" },
  { key: "transactions", label: "Transactions created" },
  { key: "invoices", label: "Invoices created" },
];

function BarChart({ label, data, days }) {
  const max = Math.max(...data);
  const total = data.reduce((a, b) => a + b, 0);
  return (
    <section className="card card-pad">
      <h2 className="card-title">{label}</h2>
      <div className="chart-total">{total.toLocaleString()}</div>
      <div className="chart">
        {max > 0 && <span className="chart-max">{max.toLocaleString()}</span>}
        <div className="chart-bars">
          {data.map((v, i) => (
            <div key={days[i]} className="chart-hit" tabIndex={0} aria-label={`${formatShort(days[i])}: ${v}`}>
              {v > 0 && <div className="chart-bar" style={{ height: `${Math.max(3, (v / max) * 100)}%` }} />}
              <span className="chart-tip"><strong>{v.toLocaleString()}</strong> · {formatShort(days[i])}</span>
            </div>
          ))}
        </div>
        <div className="chart-axis"><span>{formatShort(days[0])}</span><span>{formatShort(days[days.length - 1])}</span></div>
      </div>
    </section>
  );
}

function GrowthTable({ data }) {
  return (
    <div className="card table-wrap">
      <table>
        <thead>
          <tr><th>Day</th>{SERIES.map((s) => <th key={s.key} className="num">{s.label}</th>)}</tr>
        </thead>
        <tbody>
          {data.days.map((day, i) => (
            <tr key={day}><td>{formatShort(day)}</td>{SERIES.map((s) => <td key={s.key} className="num">{data[s.key][i].toLocaleString()}</td>)}</tr>
          )).reverse()}
        </tbody>
      </table>
    </div>
  );
}

export default function GrowthScreen() {
  const [data, setData] = useState(null);
  const [view, setView] = useState("charts");

  useEffect(() => {
    api.get("/admin/analytics").then(({ data }) => setData(data));
  }, []);

  return (
    <div>
      <PageHeader title="Growth" subtitle="Signups and activity over the last 30 days">
        <div className="filter-tabs">
          <button type="button" className={`filter-tab${view === "charts" ? " active" : ""}`} aria-pressed={view === "charts"} onClick={() => setView("charts")}><span className="inline"><ChartBar size={14} /> Charts</span></button>
          <button type="button" className={`filter-tab${view === "table" ? " active" : ""}`} aria-pressed={view === "table"} onClick={() => setView("table")}><span className="inline"><Table size={14} /> Table</span></button>
        </div>
      </PageHeader>

      {!data ? (
        <p className="muted">Loading...</p>
      ) : view === "table" ? (
        <GrowthTable data={data} />
      ) : (
        <div className="stack">
          <BarChart label={SERIES[0].label} data={data.signups} days={data.days} />
          <div className="two-col">
            {SERIES.slice(1).map((s) => <BarChart key={s.key} label={s.label} data={data[s.key]} days={data.days} />)}
          </div>
        </div>
      )}
    </div>
  );
}
