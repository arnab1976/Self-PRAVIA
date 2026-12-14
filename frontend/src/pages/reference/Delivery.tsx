import { useUI, Tag } from "../../components/ui";
import { D } from "../../lib/catalog";

export function Execution() {
  return (
    <>
      <h1 className="pt">Execution plan for a lean team</h1><p className="sub">About 3 to 4 people and 1 to 2 GPUs to reach the v0.1 Lab release in roughly 10 weeks.</p>
      <h2 className="st">Minimum team</h2>
      <div className="grid g5">{D.team.map((t: any) => <div key={t.role} className="card"><div style={{ fontSize: 20, fontWeight: 800, color: "var(--teal)" }}>{t.fte} FTE</div><h3>{t.role}</h3><p style={{ fontSize: 12.6 }}>{t.focus}</p></div>)}</div>
      <h2 className="st">Phase plan and deliverables</h2>
      <div className="grid">{D.phases.map((p: any) => <div key={p.id} className="card" style={{ borderLeft: `5px solid ${p.color}` }}>
        <div className="row" style={{ justifyContent: "space-between" }}><h3 style={{ margin: 0 }}>{p.name}</h3><div><Tag kind="gry">Weeks {p.weeks}</Tag><Tag>{p.release}</Tag></div></div>
        <div className="grid g2 mt"><div><label className="fl">Deliverables</label><p>{p.deliverables}</p></div><div><label className="fl">Exit criteria</label><p>{p.exit}</p></div></div></div>)}</div>
      <h2 className="st">Build order inside the MVP</h2>
      <table className="t"><tbody><tr><th style={{ width: 120 }}>Window</th><th>Work</th></tr>{D.buildOrder.map((b: any) => <tr key={b.w}><td><b>{b.w}</b></td><td>{b.t}</td></tr>)}</tbody></table>
      <h2 className="st">Immediate next steps</h2>
      <div className="card">{D.nextSteps.map((n: string, i: number) => <label key={n} className="row" style={{ padding: "5px 0", cursor: "pointer" }}><input type="checkbox" style={{ accentColor: "var(--teal)" }} /> <span>{i + 1}. {n}</span></label>)}</div>
    </>
  );
}

export function Roadmap() {
  const ui = useUI();
  const W = 30, pct = (w: number) => `${(w / W) * 100}%`;
  const grid = [...Array(16)].map((_, i) => <div key={i} className="gline" style={{ left: pct(i * 2) }} />);
  const show = (p: any) => ui.openDrawer(<><h3 style={{ margin: 0 }}>{p.name}</h3><Tag kind="gry">Weeks {p.weeks}</Tag><Tag>{p.release}</Tag></>,
    <dl className="kv"><dt>Deliverables</dt><dd>{p.deliverables}</dd><dt>Exit criteria</dt><dd>{p.exit}</dd><dt>Workstreams</dt><dd>{p.tasks.length ? p.tasks.map((t: any) => <div key={t.n}>{t.n} <span className="muted">(W{t.s}-W{t.e})</span></div>) : "-"}</dd>
      <dt>Agents introduced</dt><dd>{D.agents.filter((a: any) => a.phase === p.id).map((a: any) => <Tag key={a.id} kind="gry">{a.name}</Tag>)}</dd></dl>);
  return (
    <>
      <h1 className="pt">Roadmap & releases</h1><p className="sub">30-week plan from foundations to ecosystem. Click a bar for details.</p>
      <div className="gantt">
        <div className="gscale"><div /><div className="ticks">{[...Array(16)].map((_, i) => <span key={i} style={{ left: pct(i * 2) }}>W{i * 2}</span>)}</div></div>
        {D.phases.map((p: any) => <div key={p.id}>
          <div className="grow"><div className="gl ph">{p.name}</div><div className="gtrack">{grid}<div className="gbar" title={`${p.name}: weeks ${p.weeks}`} onClick={() => show(p)} style={{ left: pct(p.start), width: pct(p.end - p.start), background: p.color }}>{p.release !== "-" ? p.release : ""}</div></div></div>
          {p.tasks.map((t: any) => <div key={t.n} className="grow"><div className="gl muted">&nbsp;&nbsp;&nbsp;{t.n}</div><div className="gtrack">{grid}<div className="gbar" style={{ left: pct(t.s), width: pct(t.e - t.s), background: p.color, opacity: 0.55 }} /></div></div>)}
        </div>)}
        <div className="grow"><div className="gl ph">Release milestones</div><div className="gtrack">{D.releases.map((r: any, i: number) => <div key={r.name} title={r.name} style={{ position: "absolute", left: `calc(${pct([10, 18, 26, 30][i])} - 7px)`, top: 3, width: 14, height: 14, transform: "rotate(45deg)", background: r.color }} />)}</div></div>
      </div>
      <h2 className="st">Releases</h2>
      <div className="grid g4">{D.releases.map((r: any) => <div key={r.name} className="card" style={{ borderTop: `4px solid ${r.color}` }}><div className="row" style={{ justifyContent: "space-between" }}><h3 style={{ margin: 0 }}>{r.name}</h3><Tag kind="gry">{r.week}</Tag></div><p className="mt">{r.cap}</p><div className="mt">{r.ucs.map((u: string) => <Tag key={u}>{u}</Tag>)}</div></div>)}</div>
      <h2 className="st">Packaging and commercial options (later)</h2>
      <div className="grid g3">{D.packaging.map((p: any) => <div key={p.name} className="card"><h3>{p.name}</h3><p>{p.t}</p></div>)}</div>
    </>
  );
}

export function Risks() {
  const lv: Record<string, number> = { Low: 0, Medium: 1, High: 2 };
  const cells = [];
  for (let im = 2; im >= 0; im--) for (let lk = 0; lk < 3; lk++) {
    const rs = D.risks.map((r: any, i: number) => ({ ...r, i })).filter((r: any) => lv[r.impact] === im && lv[r.likelihood] === lk);
    const sev = im + lk;
    cells.push(<div key={`${im}${lk}`} style={{ background: sev >= 4 ? "#fecaca" : sev >= 3 ? "#fed7aa" : sev >= 2 ? "#fef3c7" : "#dcfce7", borderRadius: 8, minHeight: 74, padding: 6 }}>{rs.map((r: any) => <span key={r.i} className="tag gry" style={{ background: "#fff" }} title={r.risk}>R{r.i + 1}</span>)}</div>);
  }
  return (
    <>
      <h1 className="pt">Risks, success criteria & next steps</h1><p className="sub">Risk heatmap with mitigations; what success looks like; what to do next.</p>
      <div className="grid" style={{ gridTemplateColumns: "380px 1fr" }}>
        <div className="card"><h3>Heatmap (impact x likelihood)</h3>
          <div style={{ display: "grid", gridTemplateColumns: "60px 1fr", gap: 6, marginTop: 8 }}>
            <div style={{ display: "grid", gridTemplateRows: "repeat(3,74px)", gap: 6, fontSize: 11, color: "var(--muted)", textAlign: "right", alignItems: "center" }}><div>High</div><div>Medium</div><div>Low</div></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>{cells}</div></div>
          <div style={{ display: "grid", gridTemplateColumns: "60px repeat(3,1fr)", gap: 6, fontSize: 11, color: "var(--muted)", textAlign: "center", marginTop: 4 }}><div /><div>Low</div><div>Medium</div><div>High</div></div>
          <p className="muted" style={{ fontSize: 11.5, textAlign: "center" }}>Likelihood → &nbsp;|&nbsp; Impact ↑</p></div>
        <table className="t"><tbody><tr><th>#</th><th>Risk</th><th>Impact</th><th>Mitigation</th></tr>{D.risks.map((r: any, i: number) => <tr key={i}><td><b>R{i + 1}</b></td><td><b>{r.risk}</b></td><td><Tag kind={r.impact === "High" ? "red" : "amb"}>{r.impact}</Tag></td><td>{r.mit}</td></tr>)}</tbody></table>
      </div>
      <div className="grid g2"><div><h2 className="st">Success criteria</h2><div className="card"><ul className="clean">{D.success.map((s: string) => <li key={s}>{s}</li>)}</ul></div></div>
        <div><h2 className="st">Immediate next steps</h2><div className="card"><ol style={{ margin: 0, paddingLeft: 18 }}>{D.nextSteps.map((s: string) => <li key={s} style={{ margin: "4px 0", color: "var(--ink2)" }}>{s}</li>)}</ol></div></div></div>
    </>
  );
}
