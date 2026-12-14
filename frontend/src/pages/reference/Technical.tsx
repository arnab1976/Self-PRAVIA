import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BarChart } from "../../components/charts";
import { Chips, Dot, H, Kpi, NoDot, Tabs, Tag, useUI } from "../../components/ui";
import { download } from "../../lib/api";
import { agentById, CAT, D, SIM } from "../../lib/catalog";

export function Architecture() {
  const [sel, setSel] = useState<[number, number] | null>(null);
  const c = sel ? D.layers[sel[0]].components[sel[1]] : null;
  const l = sel ? D.layers[sel[0]] : null;
  return (
    <>
      <h1 className="pt">Solution architecture</h1>
      <p className="sub">Five layers. The control plane plans and governs runs; the execution plane generates traffic and scores results; targets are reached only through adapters; everything measured lands in the data layer and the evidence vault. Click any component.</p>
      <div className="grid" style={{ gridTemplateColumns: "1fr 340px" }}>
        <div>{D.layers.map((ly: any, li: number) => <div key={ly.id}>
          <div className="layer" style={{ background: ly.bg, borderColor: ly.color + "33" }}>
            <div className="lh" style={{ color: ly.color }}><span>{li + 1} &nbsp;{ly.name}</span><span>{ly.components.length} components</span></div>
            <div className="comps">{ly.components.map((cp: any, ci: number) => <div key={cp.name} className={`comp ${sel && sel[0] === li && sel[1] === ci ? "on" : ""}`} style={{ borderLeft: `3px solid ${ly.color}` }} onClick={() => setSel([li, ci])}><b>{cp.name}</b><small>{cp.short}</small></div>)}</div>
          </div>{li < 4 && <div style={{ textAlign: "center", color: "#94a3b8", margin: "-4px 0 6px" }}>↓</div>}</div>)}</div>
        <div><div className="card" style={{ position: "sticky", top: 70 }}>
          {c && l ? <><Tag style={{ background: l.bg, color: l.color }}>{l.name}</Tag><h3 className="mt" style={{ marginTop: 8 }}>{c.name}</h3><p>{c.desc}</p><dl className="kv mt"><dt>Implementation</dt><dd>{c.impl}</dd></dl></>
            : <><h3>Component details</h3><p className="muted">Select a component on the left to see its responsibility and implementation.</p></>}
        </div></div>
      </div>
      <h2 className="st">Evaluation run flow</h2>
      <div className="flow">{D.runFlow.map((s: any) => <div key={s.n} className="fs"><span className="num">{s.n}</span><b>{s.name}</b><small>{s.d}</small></div>)}</div>
      <h2 className="st">Component responsibilities</h2>
      <table className="t"><tbody><tr><th>Layer</th><th>Component</th><th>Responsibility</th><th>Recommended implementation</th></tr>
        {D.layers.flatMap((ly: any) => ly.components.map((cp: any) => <tr key={ly.id + cp.name}><td><Tag style={{ background: ly.bg, color: ly.color }}>{ly.name.split(" (")[0]}</Tag></td><td><b>{cp.name}</b></td><td>{cp.desc}</td><td>{cp.impl}</td></tr>))}</tbody></table>
      <h2 className="st">Deployment views</h2>
      <div className="grid g4">{D.deployments.map((d: any) => <div key={d.name} className="card"><h3>{d.name}</h3><p style={{ fontSize: 12.8 }}>{d.foot}</p><p className="mt"><Tag kind="gry">{d.use}</Tag></p></div>)}</div>
    </>
  );
}

export function Engines() {
  const E = D.engineCompare;
  const [w, setW] = useState<Record<string, number>>(Object.fromEntries(D.scoreDims.map((d: any) => [d.k, d.k === "throughput" || d.k === "ecosystem" ? 4 : 3])));
  const tot = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const rank = E.map((e: any) => ({ e, s: D.scoreDims.reduce((a: number, d: any) => a + e.scores[d.k] * w[d.k], 0) / tot })).sort((a: any, b: any) => b.s - a.s);
  const heat = ["", "#fee2e2", "#fde68a", "#fef9c3", "#d1fae5", "#a7f3d0"];
  return (
    <>
      <h1 className="pt">Engine comparison</h1>
      <p className="sub">vLLM and SGLang compared with <b>TensorRT-LLM</b>, <b>LMDeploy</b> and <b>Modular MAX</b>, plus Ollama as the local reference. In PRAVIA every engine is a <b>target under test</b> through the same adapter.</p>
      <div className="grid g3">{E.map((e: any) => <div key={e.key} className="card" style={{ borderTop: `4px solid ${SIM[e.key].color}` }}>
        <div className="row" style={{ justifyContent: "space-between" }}><h3 style={{ margin: 0, fontSize: 16 }}>{e.name}</h3><Tag kind="gry">{e.licence.length > 22 ? "Mixed licence" : e.licence}</Tag></div>
        <div className="muted" style={{ fontSize: 12, margin: "4px 0 8px" }}>{e.maker}</div>
        <dl className="kv" style={{ gridTemplateColumns: "96px 1fr", fontSize: 12.5 }}><dt>Hardware</dt><dd>{e.hardware}</dd><dt>Core tech</dt><dd>{e.tech}</dd><dt>Strengths</dt><dd>{e.strengths}</dd><dt>Watch-outs</dt><dd>{e.watch}</dd><dt>Best for</dt><dd><b>{e.bestFor}</b></dd><dt>In PRAVIA</dt><dd>{e.role}</dd></dl></div>)}</div>
      <h2 className="st">Side-by-side</h2>
      <div style={{ overflow: "auto" }}><table className="t"><tbody><tr><th>Dimension</th>{E.map((e: any) => <th key={e.key}>{e.name}</th>)}</tr>
        {[["Made by", "maker"], ["Licence", "licence"], ["Hardware", "hardware"], ["Setup effort", "setup"], ["Best for", "bestFor"], ["Watch-outs", "watch"]].map(([n, k]) => <tr key={k}><td><b>{n}</b></td>{E.map((e: any) => <td key={e.key} style={{ fontSize: 12.5 }}>{e[k]}</td>)}</tr>)}</tbody></table></div>
      <h2 className="st">Indicative scores <span className="sim">EDITORIAL, 1-5, NOT BENCHMARKS</span></h2>
      <div style={{ overflow: "auto" }}><table className="t"><tbody><tr><th>Dimension</th>{E.map((e: any) => <th key={e.key} style={{ textAlign: "center" }}>{e.name}</th>)}</tr>
        {D.scoreDims.map((d: any) => <tr key={d.k}><td><b>{d.n}</b></td>{E.map((e: any) => <td key={e.key} style={{ textAlign: "center" }}><span style={{ display: "inline-block", minWidth: 34, padding: "3px 0", borderRadius: 6, fontWeight: 800, background: heat[e.scores[d.k]] }}>{e.scores[d.k]}</span></td>)}</tr>)}</tbody></table></div>
      <h2 className="st">Which engine fits you? Decision helper</h2>
      <div className="grid" style={{ gridTemplateColumns: "360px 1fr" }}>
        <div className="card"><p className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>Set how much each factor matters (0 = not at all, 5 = critical).</p>
          {D.scoreDims.map((d: any) => <div key={d.k} style={{ marginBottom: 8 }}><label className="fl">{d.n}</label><div className="slider"><input type="range" min={0} max={5} step={1} value={w[d.k]} onChange={(e) => setW({ ...w, [d.k]: +e.target.value })} /><output>{w[d.k]}</output></div></div>)}</div>
        <div className="card"><h3>Ranking for your priorities</h3>
          <BarChart w={620} left={130} max={5.5} items={rank.map((x: any) => ({ label: x.e.name, v: x.s, color: SIM[x.e.key].color, text: `${x.s.toFixed(2)} / 5` }))} />
          <div className="callout mt"><b>Top fit: {rank[0].e.name}.</b> {rank[0].e.bestFor}. Validate with a real PRAVIA bake-off before deciding.</div></div>
      </div>
      <div className="grid g2 mt"><div className="card"><h3>Why engine-agnostic matters</h3><ul className="clean">{D.whyAgnostic.map((x: string) => <li key={x}>{x}</li>)}</ul></div>
        <div className="card"><h3>Fair-comparison protocol (built in)</h3><ul className="clean">{D.fairProtocol.map((x: string) => <li key={x}>{x}</li>)}</ul></div></div>
    </>
  );
}

export function Agents() {
  const ui = useUI();
  const [layer, setLayer] = useState("All");
  const layers = ["All", ...new Set(D.agents.map((a: any) => a.layer))] as string[];
  const show = (a: any) => ui.openDrawer(<><h3 style={{ margin: 0 }}><H s={a.icon} /> {a.name}</h3><Tag kind="gry">{a.layer}</Tag><Tag>Introduced {a.phase}</Tag></>,
    <><p>{a.role}</p><dl className="kv mt"><dt>Inputs</dt><dd>{a.inputs}</dd><dt>Outputs</dt><dd>{a.outputs}</dd><dt>Tools</dt><dd>{a.tools}</dd>
      <dt>Code</dt><dd><code>backend/app/agents/library.py</code></dd><dt>Use cases</dt><dd>{D.usecases.filter((u: any) => u.agents.includes(a.id)).map((u: any) => <Tag key={u.id}>{u.id}</Tag>)}</dd></dl></>);
  return (
    <>
      <h1 className="pt">Execution agents</h1><p className="sub">{D.agents.length} agents carry out a PRAVIA run. The orchestrator plans; specialist agents execute; the scribe records evidence. Click an agent for its contract.</p>
      <div className="filters"><Chips value={layer} onChange={setLayer} items={layers.map((v) => ({ v }))} /></div>
      <div className="grid g3">{D.agents.filter((a: any) => layer === "All" || a.layer === layer).map((a: any) => <div key={a.id} className="card click" onClick={() => show(a)}>
        <div className="row" style={{ justifyContent: "space-between" }}><span style={{ fontSize: 24 }}><H s={a.icon} /></span><span><Tag kind="gry">{a.layer}</Tag><Tag>{a.phase}</Tag></span></div>
        <h3 className="mt" style={{ marginTop: 6 }}>{a.name}</h3><p style={{ fontSize: 12.8 }}>{a.role}</p></div>)}</div>
      <h2 className="st">Agent x use case matrix</h2>
      <div style={{ overflow: "auto" }}><table className="t"><tbody><tr><th>Agent</th>{D.usecases.map((u: any) => <th key={u.id} style={{ textAlign: "center" }}>{u.id}</th>)}<th>Phase</th></tr>
        {D.agents.map((a: any) => <tr key={a.id}><td><b><H s={a.icon} /> {a.name}</b></td>{D.usecases.map((u: any) => <td key={u.id} style={{ textAlign: "center" }}>{u.agents.includes(a.id) ? <Dot /> : <NoDot />}</td>)}<td><Tag kind="gry">{a.phase}</Tag></td></tr>)}</tbody></table></div>
      <h2 className="st">Agent collaboration in a run</h2>
      <div className="flow">{[["orchestrator", "plans DAG"], ["suite", "builds suite"], ["connector", "validates targets"], ["privacy", "redacts PII"], ["traffic", "steady + burst"], ["telemetry", "engine/GPU metrics"], ["judge", "scores quality"], ["agenttest", "agent scenarios"], ["cost", "CAOR"], ["gate", "pass / fail"], ["scribe", "evidence pack"]].map(([id, d], i) => {
        const a = agentById(id); return <div key={id} className="fs"><span className="num">{i + 1}</span><b><H s={a.icon} /> {a.name.replace(" Agent", "")}</b><small>{d}</small></div>; })}</div>
    </>
  );
}

export function Tools() {
  const T = D.toolsBuild, M = D.modNames;
  const cats = ["All", ...new Set(T.map((t: any) => t.cat))] as string[];
  const [tab, setTab] = useState("cards");
  const [cat, setCat] = useState("All");
  const rows = T.filter((t: any) => cat === "All" || t.cat === cat);
  const ph: Record<string, string> = { P0: "Phase 0", P1: "Phase 1", P2: "Phase 2", P3: "Phase 3", P4: "Phase 4" };
  const csv = () => download("pravia_tools_and_technology_stack.csv", [["Tool", "Category", "Licence", "Phase", "Modules", "Contribution"], ...T.map((t: any) => [t.tool, t.cat, t.lic, t.phase, t.mods.map((m: string) => M[m]).join("; "), t.contrib])].map((r) => r.map((c: string) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
  return (
    <>
      <h1 className="pt">Tools & Technology Stack</h1><p className="sub">Every tool used to build PRAVIA, and exactly what it contributes to the application.</p>
      <div className="grid g4"><Kpi v={T.length} l="Tools in the build" /><Kpi v={cats.length - 1} l="Categories" /><Kpi v={`${Math.round((T.filter((t: any) => /Apache|MIT|BSD|PSF|PostgreSQL/.test(t.lic)).length / T.length) * 100)}%`} l="Permissive open-source licences" /><Kpi v={Object.keys(M).length} l="Modules supported (incl. multi-tenant)" /></div>
      <div className="mt"><Tabs value={tab} onChange={setTab} tabs={[{ v: "cards", l: "By category" }, { v: "matrix", l: "Tool x module matrix" }, { v: "phase", l: "Build sequence by phase" }, { v: "ref", l: "Reference stack table" }, { v: "repo", l: "Where it lives in this repo" }]} /></div>
      {tab !== "ref" && tab !== "repo" && <div className="filters"><Chips value={cat} onChange={setCat} items={cats.map((v) => ({ v }))} /><button className="btn sm" style={{ marginLeft: "auto" }} onClick={csv}>⇩ Download CSV</button></div>}
      {tab === "cards" && <div className="grid g3">{rows.map((t: any) => <div key={t.tool} className="card"><div className="row" style={{ justifyContent: "space-between" }}><h3 style={{ margin: 0 }}>{t.tool}</h3><Tag kind="gry">{t.cat}</Tag></div>
        <p className="mt" style={{ fontSize: 13 }}><b>Contribution:</b> {t.contrib}</p><div className="mt">{t.mods.map((m: string) => <Tag key={m} kind={m === "MT" ? "amb" : ""}>{m === "MT" ? "Multi-tenant" : `${m} ${M[m]}`}</Tag>)}</div>
        <div className="row mt" style={{ fontSize: 11.5 }}><Tag kind="p2">{ph[t.phase]}</Tag><span className="muted">Licence: {t.lic}</span></div></div>)}</div>}
      {tab === "matrix" && <div style={{ overflow: "auto" }}><table className="t"><tbody><tr><th>Tool</th>{Object.keys(M).map((k) => <th key={k} style={{ textAlign: "center", fontSize: 11 }}>{k === "MT" ? "Multi-tenant" : k}<br /><span style={{ fontWeight: 400, opacity: 0.8 }}>{k === "MT" ? "" : M[k]}</span></th>)}</tr>
        {rows.map((t: any) => <tr key={t.tool}><td><b>{t.tool}</b></td>{Object.keys(M).map((k) => <td key={k} style={{ textAlign: "center" }}>{t.mods.includes(k) ? <Dot /> : <NoDot />}</td>)}</tr>)}</tbody></table></div>}
      {tab === "phase" && <div className="grid g5">{D.phases.map((p: any) => <div key={p.id} className="card" style={{ borderTop: `4px solid ${p.color}` }}><b>{p.name}</b><div className="muted" style={{ fontSize: 11.5 }}>Weeks {p.weeks} · {p.release}</div>
        <div className="mt">{rows.filter((t: any) => t.phase === p.id).map((t: any) => <div key={t.tool} style={{ fontSize: 12.5, padding: "4px 0", borderBottom: "1px solid var(--line)" }}>{t.tool}</div>)}</div></div>)}</div>}
      {tab === "ref" && <table className="t"><tbody><tr><th>Layer</th><th>Recommended</th><th>Alternatives / notes</th></tr>{D.stack.map((s: any) => <tr key={s.layer}><td><b>{s.layer}</b></td><td>{s.rec}</td><td>{s.alt}</td></tr>)}</tbody></table>}
      {tab === "repo" && <table className="t"><tbody><tr><th>Concern</th><th>Implemented in this repository</th><th>Production upgrade</th></tr>
        {[["API & multi-tenancy", "backend/app/main.py, auth.py, routers/*", "Keycloak SSO, PostgreSQL RLS"], ["Agents & orchestration", "backend/app/agents/*", "Temporal workflows"], ["Engine adapters", "backend/app/adapters/*", "add per-engine telemetry parsers"],
          ["Load & Burst Lab", "backend/app/loadgen/open_loop.py + engine/simulator.py", "distributed workers (Ray)"], ["Gates & evidence", "backend/app/engine/gates.py", "Sigstore/cosign signing, object lock"],
          ["Metrics storage", "SQLAlchemy models (SQLite/PostgreSQL)", "ClickHouse for per-request rows"], ["Web console", "frontend/src (React + TypeScript + Vite)", "same"], ["CLI / CI gate", "backend/app/cli.py, .github/workflows/ci.yml", "GitHub/GitLab plug-in"], ["Deployment", "docker-compose.yml, infra/k8s", "Helm chart, GPU Operator"]]
          .map((r) => <tr key={r[0]}><td><b>{r[0]}</b></td><td><code>{r[1]}</code></td><td>{r[2]}</td></tr>)}</tbody></table>}
    </>
  );
}

export function Schemas() {
  const { id } = useParams();
  const nav = useNavigate();
  const cur = CAT.schemas.find((s: any) => s.id === (id || "runspec")) || CAT.schemas[0];
  const ex = cur.example || { note: "Generated at runtime - see the API (/docs) or the journey output", schema: cur.id };
  const schema = cur.schema || { note: "See backend/app/schemas.py and engine/simulator.py::summary" };
  return (
    <>
      <h1 className="pt">Input & output schemas</h1><p className="sub">Contracts between the console, the API, the agents and the evidence vault. Implemented as Pydantic models in <code>backend/app/schemas.py</code>; live OpenAPI docs at <code>/docs</code>.</p>
      <div className="grid" style={{ gridTemplateColumns: "260px 1fr" }}>
        <div className="card" style={{ padding: 8 }}>{["Input", "Output"].map((d) => <div key={d}><div className="navgrp" style={{ color: "var(--muted)" }}>{d}s</div>
          {CAT.schemas.filter((s: any) => s.dir === d).map((s: any) => <div key={s.id} className="agentrow" style={{ cursor: "pointer", background: s.id === cur.id ? "var(--tealL)" : "" }} onClick={() => nav(`/app/schemas/${s.id}`)}><Tag kind={d === "Input" ? "" : "p3"}>{d === "Input" ? "IN" : "OUT"}</Tag>{s.name}</div>)}</div>)}</div>
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between" }}><div><Tag kind={cur.dir === "Input" ? "" : "p3"}>{cur.dir}</Tag><h3 style={{ display: "inline", marginLeft: 4 }}>{cur.name}</h3></div>
            <div className="row"><button className="btn sm" onClick={() => download(`${cur.name.replace(/ /g, "_")}.schema.json`, JSON.stringify(schema, null, 2))}>⇩ Schema</button><button className="btn sm" onClick={() => download(`${cur.name.replace(/ /g, "_")}.example.json`, JSON.stringify(ex, null, 2))}>⇩ Example</button></div></div>
          <p className="mt">{cur.desc}</p>
          <div className="grid g2 mt"><div><label className="fl">JSON Schema</label><pre className="code">{JSON.stringify(schema, null, 2)}</pre></div><div><label className="fl">Example payload</label><pre className="code">{JSON.stringify(ex, null, 2)}</pre></div></div>
        </div>
      </div>
    </>
  );
}
