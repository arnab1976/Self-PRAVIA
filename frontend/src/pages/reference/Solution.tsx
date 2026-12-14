import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Chips, Dot, H, Kpi, NoDot, Prio, Slider, Tabs, Tag, useUI } from "../../components/ui";
import { agentById, D } from "../../lib/catalog";
import { inTenant, useSession } from "../../lib/useSession";

export function UseCases() {
  const { id } = useParams();
  const nav = useNavigate();
  const ui = useUI();
  const s = useSession();
  const [p, setP] = useState("All");
  const show = (ucId: string) => {
    const u = D.usecases.find((x: any) => x.id === ucId);
    if (!u) return;
    ui.openDrawer(<><span className="pill-num">{u.id} · {u.release}</span><h3 style={{ margin: "2px 0" }}>{u.title}</h3><Prio p={u.prio} /></>,
      <><dl className="kv"><dt>Trigger</dt><dd>{u.trigger}</dd><dt>Primary actor</dt><dd>{u.actor}</dd><dt>Flow</dt><dd><ol style={{ margin: 0, paddingLeft: 18 }}>{u.flow.map((f: string) => <li key={f}>{f}</li>)}</ol></dd>
        <dt>Outputs</dt><dd>{u.outputs}</dd><dt>Business value</dt><dd>{u.value}</dd>
        <dt>Modules</dt><dd>{u.modules.map((m: string) => <Tag key={m} kind="gry">{m} {D.modules.find((x: any) => x.id === m).name}</Tag>)}</dd>
        <dt>Agents</dt><dd>{u.agents.map((a: string) => <Tag key={a}><H s={agentById(a).icon} /> {agentById(a).name}</Tag>)}</dd></dl>
        {inTenant(s) && <button className="btn pri mt" onClick={() => { ui.closeDrawer(); nav(`/app/journey/${u.id}`); }}>▶ Simulate this use case</button>}</>);
  };
  useEffect(() => { if (id) show(id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <h1 className="pt">Core use cases</h1><p className="sub">Eight use cases, each written as a backlog epic. Click a card for detail, or simulate it in the journey.</p>
      <div className="filters"><Chips value={p} onChange={setP} items={[{ v: "All", l: "All priorities" }, { v: "P1", l: "P1 · MVP" }, { v: "P2", l: "P2 · Pro" }, { v: "P3", l: "P3 · Enterprise" }]} /></div>
      <div className="grid g2 ucgrid">{D.usecases.filter((u: any) => p === "All" || u.prio === p).map((u: any) => (
        <div key={u.id} className="card click" onClick={() => show(u.id)}><h3><span>{u.id} · {u.title}</span><Prio p={u.prio} /></h3><p style={{ fontSize: 13 }}>{u.trigger}</p>
          <div className="mt row" style={{ justifyContent: "space-between" }}><div>{u.modules.map((m: string) => <Tag key={m} kind="gry">{m}</Tag>)}</div>
            {inTenant(s) && <button className="btn sm pri" onClick={(e) => { e.stopPropagation(); nav(`/app/journey/${u.id}`); }}>Simulate ▶</button>}</div></div>))}</div>
    </>
  );
}

export function Product() {
  const ui = useUI();
  const showModule = (m: any) => ui.openDrawer(<><span className="pill-num">{m.id}</span><h3 style={{ margin: "2px 0" }}><H s={m.icon} /> {m.name}</h3></>,
    <><p>{m.does}</p><dl className="kv mt"><dt>Key outputs</dt><dd>{m.outputs}</dd><dt>Requirements</dt><dd>{D.fr.filter((f: any) => f.mod === m.id).map((f: any) => <div key={f.id}><Prio p={f.prio} /> <b>{f.id}</b> {f.text}</div>)}</dd>
      <dt>Use cases</dt><dd>{D.usecases.filter((u: any) => u.modules.includes(m.id)).map((u: any) => <Tag key={u.id}>{u.id}</Tag>)}</dd></dl></>);
  return (
    <>
      <h1 className="pt">Product & Modules</h1><p className="sub">PRAVIA sits <b>beside</b> inference, not inside it. It drives traffic at whatever serves models, scores what comes back, and records the evidence.</p>
      <table className="t"><tbody><tr><th style={{ width: "23%" }}>Module</th><th>What it does</th><th style={{ width: "22%" }}>Key outputs</th><th style={{ width: "16%" }}>Requirements</th></tr>
        {D.modules.map((m: any) => <tr key={m.id} style={{ cursor: "pointer" }} onClick={() => showModule(m)}><td><b><H s={m.icon} /> {m.id} {m.name}</b></td><td>{m.does}</td><td>{m.outputs}</td><td>{D.fr.filter((f: any) => f.mod === m.id).map((f: any) => <Tag key={f.id} kind="gry">{f.id}</Tag>)}</td></tr>)}</tbody></table>
      <h2 className="st">Trust maturity model</h2>
      <div className="mat">{D.maturity.map((x: any, i: number) => <div key={x.stage} style={{ display: "contents" }}>
        <div className="m" style={{ borderTop: `4px solid ${x.color}` }}><div className="lvl" style={{ color: x.color }}>{x.stage}</div><h3 style={{ margin: "4px 0" }}>{x.name}</h3><p className="muted">{x.desc}</p><p style={{ fontSize: 12.6, marginTop: 8 }}><b>PRAVIA support:</b> {x.support}</p></div>
        {i < 2 && <div style={{ alignSelf: "center", fontSize: 22, color: "#94a3b8" }}>→</div>}</div>)}</div>
      <h2 className="st">What PRAVIA is not</h2><div className="card"><ul className="clean">{D.notList.map((n: string) => <li key={n}>{n}</li>)}</ul></div>
    </>
  );
}

export function Personas() {
  return (
    <>
      <h1 className="pt">Target users and personas</h1><p className="sub">Who uses PRAVIA, the question each one brings, and where they work in the product.</p>
      <div className="grid g3">{D.personas.map((p: any) => <div key={p.role} className="card"><div style={{ fontSize: 24 }}><H s={p.icon} /></div><h3>{p.role}</h3><p style={{ fontStyle: "italic" }}>"{p.q}"</p><p className="mt muted" style={{ fontSize: 12.6 }}><b>Uses:</b> {p.uses}</p></div>)}</div>
    </>
  );
}

export function Metrics() {
  const [fam, setFam] = useState("All");
  const [c, setC] = useState({ gpuh: 8, rate: 1.4, api: 0, retry: 2.5, held: 1.8, resp: 120000, q: 93, ot: 96 });
  const fams = ["All", ...new Set(D.metrics.map((m: any) => m.family))] as string[];
  const cost = c.gpuh * c.rate + c.api + c.retry + c.held, acc = (c.resp * c.q / 100) * (c.ot / 100), caor = cost / Math.max(1, acc), naive = cost / c.resp;
  return (
    <>
      <h1 className="pt">Metrics framework & CAOR calculator</h1><p className="sub">Every metric is computed per request and stored, so any aggregate can be recomputed and audited.</p>
      <div className="filters"><Chips value={fam} onChange={setFam} items={fams.map((f) => ({ v: f }))} /></div>
      <table className="t"><tbody><tr><th style={{ width: "14%" }}>Family</th><th style={{ width: "22%" }}>Metric</th><th>Definition / how computed</th></tr>
        {D.metrics.filter((m: any) => fam === "All" || m.family === fam).map((m: any) => <tr key={m.name}><td><Tag kind="gry">{m.family}</Tag></td><td><b>{m.name}</b></td><td>{m.def}</td></tr>)}</tbody></table>
      <div className="callout mt"><b>Design rule:</b> a response only counts as "good" if it is <i>both</i> correct enough and fast enough.</div>
      <h2 className="st">Interactive CAOR calculator <span className="sim">SIMULATED INPUTS</span></h2>
      <div className="grid g2"><div className="card">
        <Slider label="GPU hours" min={0} max={48} step={0.5} value={c.gpuh} onChange={(v) => setC({ ...c, gpuh: v })} />
        <Slider label="GPU rate ($/hr)" min={0.2} max={6} step={0.1} value={c.rate} onChange={(v) => setC({ ...c, rate: v })} />
        <Slider label="API spend ($)" min={0} max={500} step={5} value={c.api} onChange={(v) => setC({ ...c, api: v })} />
        <Slider label="Billable retries ($)" min={0} max={50} step={0.5} value={c.retry} onChange={(v) => setC({ ...c, retry: v })} />
        <Slider label="Capacity held during recovery ($)" min={0} max={50} step={0.5} value={c.held} onChange={(v) => setC({ ...c, held: v })} />
        <Slider label="Total responses" min={1000} max={500000} step={1000} value={c.resp} onChange={(v) => setC({ ...c, resp: v })} fmt={(v) => v.toLocaleString()} />
        <Slider label="Quality pass rate (%)" min={50} max={100} step={0.5} value={c.q} onChange={(v) => setC({ ...c, q: v })} />
        <Slider label="On-time rate (%)" min={50} max={100} step={0.5} value={c.ot} onChange={(v) => setC({ ...c, ot: v })} />
      </div><div className="card"><h3>Result</h3>
        <div className="grid g2"><Kpi v={`$${cost.toFixed(2)}`} l="Total serving spend" /><Kpi v={Math.round(acc).toLocaleString()} l="Acceptable on-time responses" />
          <Kpi v={`$${(caor * 1000).toFixed(3)}`} l="CAOR per 1,000 good responses" c="var(--teal)" /><Kpi v={`$${(naive * 1000).toFixed(3)}`} l="Naive cost per 1,000 responses" /></div>
        <div className="callout amb mt">CAOR is <b>{((caor / naive - 1) * 100).toFixed(1)}%</b> higher than the naive cost per response, because {(100 - (acc / c.resp) * 100).toFixed(1)}% of responses were either not good enough or not on time.</div>
        <div className="formula mt">CAOR = (GPU time x rate + API spend + billable retries + capacity held during recovery) / responses meeting BOTH quality Q AND latency SLO</div>
      </div></div>
    </>
  );
}

export function Requirements() {
  const [tab, setTab] = useState("fr");
  const [q, setQ] = useState("");
  const [p, setP] = useState("All");
  const [m, setM] = useState("");
  const rows = D.fr.filter((f: any) => (p === "All" || f.prio === p) && (!m || f.mod === m) && (f.text + f.id).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <h1 className="pt">Requirements</h1><p className="sub">Functional requirements by priority and module, and the non-functional requirements every release must meet.</p>
      <Tabs value={tab} onChange={setTab} tabs={[{ v: "fr", l: `Functional (${D.fr.length})` }, { v: "nfr", l: `Non-functional (${D.nfr.length})` }, { v: "trace", l: "Traceability" }]} />
      {tab === "fr" && <>
        <div className="filters"><input className="f" placeholder="Filter requirements..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
          <Chips value={p} onChange={setP} items={["All", "P1", "P2", "P3"].map((v) => ({ v }))} />
          <select className="f" value={m} onChange={(e) => setM(e.target.value)}><option value="">All modules</option>{D.modules.map((x: any) => <option key={x.id} value={x.id}>{x.id} {x.name}</option>)}</select></div>
        <table className="t"><tbody><tr><th style={{ width: 80 }}>ID</th><th>Requirement</th><th style={{ width: 170 }}>Module</th><th style={{ width: 80 }}>Priority</th></tr>
          {rows.map((f: any) => <tr key={f.id}><td><b>{f.id}</b></td><td>{f.text}</td><td>{f.mod} {D.modules.find((x: any) => x.id === f.mod).name}</td><td><Prio p={f.prio} /></td></tr>)}</tbody></table>
        <p className="muted" style={{ fontSize: 12 }}>{rows.length} of {D.fr.length} shown</p></>}
      {tab === "nfr" && <table className="t"><tbody><tr><th style={{ width: "18%" }}>Area</th><th>Requirement</th><th style={{ width: "26%" }}>Target</th></tr>{D.nfr.map((n: any) => <tr key={n.area}><td><b>{n.area}</b></td><td>{n.req}</td><td><Tag>{n.target}</Tag></td></tr>)}</tbody></table>}
      {tab === "trace" && <div style={{ overflow: "auto" }}><p className="muted">Which functional requirements each use case depends on (via its modules).</p>
        <table className="t"><tbody><tr><th>Requirement</th>{D.usecases.map((u: any) => <th key={u.id} style={{ textAlign: "center" }}>{u.id}</th>)}</tr>
          {D.fr.map((f: any) => <tr key={f.id}><td><b>{f.id}</b> <span className="muted">{f.mod}</span></td>{D.usecases.map((u: any) => <td key={u.id} style={{ textAlign: "center" }}>{u.modules.includes(f.mod) ? <Dot /> : <NoDot />}</td>)}</tr>)}</tbody></table></div>}
    </>
  );
}
