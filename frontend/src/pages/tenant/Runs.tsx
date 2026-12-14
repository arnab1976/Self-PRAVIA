import { useState } from "react";
import { Tag, useUI } from "../../components/ui";
import { api, download } from "../../lib/api";
import { D, engineColor, engineName } from "../../lib/catalog";
import { useApi } from "../../lib/useApi";

export function RunsTable({ rows }: { rows: any[] }) {
  const ui = useUI();
  const show = async (id: string) => {
    const r = await api<any>(`/api/runs/${id}`);
    const p = r.pack;
    ui.openDrawer(
      <><span className="pill-num">{r.use_case} · {r.date.slice(0, 16).replace("T", " ")}</span><h3 style={{ margin: "2px 0" }}>{r.id}</h3><Tag kind={r.pass_count ? "grn" : "red"}>{r.pass_count}/{r.total} targets pass</Tag></>,
      <>
        <p><b>Recommendation:</b> {r.recommendation}</p><p className="muted" style={{ fontSize: 12 }}>Run by {r.created_by}</p>
        <table className="t"><tbody><tr><th>Target</th><th>Quality</th><th>p95 burst</th><th>Timeouts</th><th>CAOR /1k</th><th>Gate</th></tr>
          {p.results.map((x: any, i: number) => <tr key={x.target}><td><b>{x.target}</b></td><td>{(x.quality_pass_rate * 100).toFixed(1)}%</td><td>{x.e2e_s_p95_burst}s</td><td>{(x.timeout_rate_burst * 100).toFixed(2)}%</td><td>${x.caor_usd_per_1k_burst}</td><td><Tag kind={p.gate_decisions[i].decision === "PASS" ? "grn" : "red"}>{p.gate_decisions[i].decision}</Tag></td></tr>)}</tbody></table>
        <p className="mt" style={{ fontSize: 12 }}><b>Integrity:</b> <code>sha256:{p.integrity.sha256.slice(0, 32)}...</code></p>
        <button className="btn pri" onClick={() => download(`pravia_evidence_${r.id}.json`, JSON.stringify(p, null, 2))}>⇩ Download evidence pack</button>
        <h4 className="mt">Agent log</h4>
        <div className="console" style={{ height: 260 }}>{r.events.map((e: any, i: number) => <div key={i} className="ln"><span className="ag">[{e.agent}]</span> {e.message}</div>)}</div>
      </>,
    );
  };
  return (
    <table className="t"><tbody>
      <tr><th>Run</th><th>Date</th><th>Use case</th><th>Targets</th><th>Gates</th><th /></tr>
      {rows.length ? rows.map((r) => (
        <tr key={r.id}><td style={{ fontSize: 12 }}><b>{r.id}</b></td><td style={{ fontSize: 12 }}>{r.date.slice(0, 10)}</td><td>{r.use_case}</td>
          <td>{r.targets.map((k: string) => <span key={k} className="tag" style={{ background: engineColor(k) + "22", color: engineColor(k) }}>{engineName(k)}</span>)}</td>
          <td><Tag kind={r.pass_count ? "grn" : "red"}>{r.pass_count}/{r.total} pass</Tag></td><td><button className="btn sm" onClick={() => show(r.id)}>View</button></td></tr>
      )) : <tr><td colSpan={6} className="muted">No runs yet - start a journey.</td></tr>}
    </tbody></table>
  );
}

export default function Runs() {
  const [uc, setUc] = useState("");
  const { data } = useApi<any[]>(`/api/runs${uc ? `?use_case=${uc}` : ""}`, [uc]);
  return (
    <>
      <h1 className="pt">Runs & Evidence Vault</h1>
      <p className="sub">Every evaluation run for this tenant, with its signed evidence pack. Only this tenant can see these records.</p>
      <div className="filters">
        <select className="f" value={uc} onChange={(e) => setUc(e.target.value)}><option value="">All use cases</option>{D.usecases.map((u: any) => <option key={u.id} value={u.id}>{u.id} {u.title}</option>)}</select>
        <button className="btn sm" onClick={() => download("pravia_runs.json", JSON.stringify(data || [], null, 2))}>⇩ Export run list</button>
      </div>
      <RunsTable rows={data || []} />
    </>
  );
}
