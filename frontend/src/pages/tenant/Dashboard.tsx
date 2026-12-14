import { useNavigate } from "react-router-dom";
import { Kpi, PageTitle, Prio, Progress, ST } from "../../components/ui";
import { D, engineColor, engineName } from "../../lib/catalog";
import { useApi } from "../../lib/useApi";
import { RunsTable } from "./Runs";

export default function Dashboard() {
  const nav = useNavigate();
  const { data: d, error } = useApi<any>("/api/tenant/dashboard");
  if (error) return <div className="callout amb">{error}</div>;
  if (!d) return <p className="muted">Loading workspace...</p>;
  const t = d.tenant, p = d.plan;
  return (
    <>
      <PageTitle title={`${t.name} workspace`} sub={`${t.industry} · ${p.id} plan · ${t.region} · ${t.isolation}`} right={<button className="btn pri" onClick={() => nav("/app/journey")}>▶ Start Journey</button>} />
      <div className="grid g5">
        <Kpi v={`${d.runs_this_month} / ${p.runs}`} l="Runs this month / quota" />
        <Kpi v={`${(d.avg_quality * 100).toFixed(1)}%`} l="Average quality pass rate" />
        <Kpi v={`${(d.gate_pass_rate * 100).toFixed(0)}%`} l="Targets passing gates" c="#059669" />
        <Kpi v={d.top_engine || "-"} l="Most recommended engine" c="#2563eb" />
        <Kpi v={d.avg_caor_per_1k != null ? `$${d.avg_caor_per_1k.toFixed(3)}` : "-"} l="Avg CAOR per 1k good answers" />
      </div>
      <div className="mt"><Progress pct={(d.runs_this_month / p.runs) * 100} /></div>
      <div className="grid g2 mt">
        <div><ST>Recent runs</ST><RunsTable rows={d.recent_runs} /><button className="btn sm mt" onClick={() => nav("/app/runs")}>All runs →</button></div>
        <div>
          <ST>Quick start a use case</ST>
          <div className="grid g2">{D.usecases.slice(0, 6).map((u: any) => <div key={u.id} className="optcard" onClick={() => nav(`/app/journey/${u.id}`)}><h4>{u.id} <Prio p={u.prio} /></h4><p>{u.title}</p></div>)}</div>
          <ST>Registered targets</ST>
          <div>{t.targets.map((k: string) => <span key={k} className="tag" style={{ background: engineColor(k) + "22", color: engineColor(k) }}>{engineName(k)}</span>)}</div>
          <ST>Team</ST>
          <div>{d.users.map((u: any) => <div key={u.email} className="agentrow"><span className="dot done" />{u.name} <span className="muted" style={{ fontSize: 11.5 }}>{u.role}</span></div>)}</div>
        </div>
      </div>
    </>
  );
}
