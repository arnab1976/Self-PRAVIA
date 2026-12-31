import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart } from "../../components/charts";
import { Kpi, PageTitle, Progress, Sim, ST, Tag, useUI } from "../../components/ui";
import { api, download, getSession, setSession } from "../../lib/api";
import { D } from "../../lib/catalog";
import { useApi } from "../../lib/useApi";
import { TC as TCAT } from "../../lib/targets";

const PAL = ["#0f9488", "#2563eb", "#d97706", "#7c3aed", "#16a34a", "#db2777"];

export function AuditTable({ rows }: { rows: any[] }) {
  return (
    <table className="t"><tbody><tr><th style={{ width: 170 }}>Time</th><th>Actor</th><th>Tenant</th><th>Action</th></tr>
      {rows.length ? rows.map((a, i) => <tr key={i}><td style={{ fontSize: 12 }}>{new Date(a.ts).toLocaleString()}</td><td>{a.actor}</td><td>{a.tenant || <span className="muted">platform</span>}</td><td>{a.action}</td></tr>)
        : <tr><td colSpan={4} className="muted">No entries</td></tr>}</tbody></table>
  );
}

function useSupportView() {
  const nav = useNavigate();
  const ui = useUI();
  return async (id: string, name: string) => {
    await api(`/api/provider/support-view/${id}`, { method: "POST" });
    setSession({ ...getSession()!, viewAs: id, viewAsName: name });
    ui.toast(`Support view: ${name}`);
    nav("/app/dashboard");
  };
}

function NewTenant({ onDone }: { onDone: () => void }) {
  const ui = useUI();
  const [f, setF] = useState({ name: "", industry: "Banking (BFSI)", plan: "Lab", region: "India - Mumbai", isolation: D.isolationModels[0].name, admin_email: "" });
  const [err, setErr] = useState("");
  const sel = (k: keyof typeof f, opts: string[]) => <select className="f" style={{ width: "100%" }} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>{opts.map((o) => <option key={o}>{o}</option>)}</select>;
  const submit = async () => { try { await api("/api/provider/tenants", { body: f }); ui.closeModal(); ui.toast(`Tenant created: ${f.name} (password: demo)`); onDone(); } catch (e: any) { setErr(e.message); } };
  return (
    <>
      <h3 style={{ marginTop: 0 }}>Create tenant</h3>
      <div className="grid g2">
        <div className="field"><label className="fl">Organisation name</label><input className="f" style={{ width: "100%" }} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Nova Insurance" /></div>
        <div className="field"><label className="fl">Industry</label>{sel("industry", ["Banking (BFSI)", "Insurance", "Healthcare", "Pharma", "Retail", "Telecom", "Manufacturing", "Public sector"])}</div>
        <div className="field"><label className="fl">Plan</label>{sel("plan", D.plans.map((p: any) => p.id))}</div>
        <div className="field"><label className="fl">Region</label>{sel("region", ["India - Mumbai", "India - Hyderabad", "EU - Frankfurt", "US - Virginia", "UK - London", "Singapore"])}</div>
        <div className="field"><label className="fl">Isolation model</label>{sel("isolation", D.isolationModels.map((m: any) => m.name))}</div>
        <div className="field"><label className="fl">Tenant admin email</label><input className="f" style={{ width: "100%" }} value={f.admin_email} onChange={(e) => setF({ ...f, admin_email: e.target.value })} placeholder="admin@company.demo" /></div>
      </div>
      <div style={{ color: "var(--red)", fontSize: 12.5, minHeight: 16 }}>{err}</div>
      <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn" onClick={ui.closeModal}>Cancel</button><button className="btn pri" onClick={submit}>Create tenant</button></div>
    </>
  );
}

export function Console() {
  const ui = useUI();
  const support = useSupportView();
  const { data: d, reload } = useApi<any>("/api/provider/overview");
  if (!d) return <p className="muted">Loading...</p>;
  const reset = async () => { await api("/api/provider/reset-demo", { method: "POST" }); ui.toast("Demo data reset"); reload(); };
  return (
    <>
      <PageTitle title="Provider Console" sub={<>Operate PRAVIA across all tenants. Tenant data stays isolated; this view shows platform-level metadata only. <Sim /></>}
        right={<><button className="btn" onClick={reset}>↻ Reset demo data</button><button className="btn pri" onClick={() => ui.openModal(<NewTenant onDone={reload} />)}>+ Create tenant</button></>} />
      <div className="grid g5">
        <Kpi v={`${d.active} / ${d.total}`} l="Active tenants" /><Kpi v={d.targets} l="Registered targets" /><Kpi v={d.certifications} l="Scorecards issued" />
        <Kpi v={`${Math.round(d.pass_rate * 100)}%`} l="Targets currently PASS" c="#059669" /><Kpi v={`$${d.mrr.toLocaleString()}`} l="Monthly recurring revenue (illustrative)" c="#0f9488" />
      </div>
      <div className="grid g2 mt">
        <div><ST>Scorecards by tenant</ST><BarChart left={100} items={d.tenants.map((t: any, i: number) => ({ label: t.name.split(" ")[0], v: t.certifications, color: PAL[i % 6], text: `${t.certifications} scorecards` }))} /></div>
        <div><ST>Targets by category (all tenants)</ST><BarChart left={110} items={TCAT.categories.map((c: any) => ({ label: `${c.id} ${c.name.split(" ")[0]}`, v: d.by_category[c.id], color: c.color, text: `${d.by_category[c.id]} targets` }))} /></div>
      </div>
      <ST>Tenants at a glance</ST>
      <div className="grid g4">{d.tenants.map((t: any) => (
        <div key={t.id} className="card"><div className="row" style={{ justifyContent: "space-between" }}><b>{t.name}</b><Tag kind={t.status === "Active" ? "grn" : "red"}>{t.status}</Tag></div>
          <div className="muted" style={{ fontSize: 12 }}>{t.industry} · {t.plan} · {t.region}</div>
          <div className="mt" style={{ fontSize: 12.5 }}>{t.targets} targets · tests {t.runs_month} / {t.quota}</div><Progress pct={(t.runs_month / t.quota) * 100} />
          <button className="btn sm mt" onClick={() => support(t.id, t.name)}>Open support view</button></div>))}</div>
      <ST>Recent platform activity</ST><AuditTable rows={d.recent_audit} />
    </>
  );
}

export function Tenants() {
  const ui = useUI();
  const support = useSupportView();
  const { data, reload } = useApi<any[]>("/api/provider/tenants");
  const patch = async (id: string, body: any) => { await api(`/api/provider/tenants/${id}`, { method: "PATCH", body }); ui.toast("Tenant updated"); reload(); };
  return (
    <>
      <PageTitle title="Tenants" sub="Onboard organisations, set plan, region and isolation, suspend or reactivate, or open an audited support view." right={<button className="btn pri" onClick={() => ui.openModal(<NewTenant onDone={reload} />)}>+ Create tenant</button>} />
      <table className="t"><tbody><tr><th>Tenant</th><th>Industry</th><th>Plan</th><th>Region</th><th>Isolation</th><th>Users</th><th>Targets</th><th>Tests (month / quota)</th><th>Status</th><th>Actions</th></tr>
        {(data || []).map((t) => <tr key={t.id}><td><b>{t.name}</b><div className="muted" style={{ fontSize: 11 }}>{t.id} · since {t.created}</div></td><td>{t.industry}</td>
          <td><select className="f" value={t.plan} onChange={(e) => patch(t.id, { plan: e.target.value })}>{D.plans.map((p: any) => <option key={p.id}>{p.id}</option>)}</select></td>
          <td>{t.region}</td><td style={{ fontSize: 12 }}>{t.isolation}</td><td>{t.users}</td><td>{t.targets} / {t.max_targets}</td><td>{t.runs_month} / {t.quota}</td><td><Tag kind={t.status === "Active" ? "grn" : "red"}>{t.status}</Tag></td>
          <td><div className="row" style={{ flexWrap: "nowrap" }}><button className="btn sm" onClick={() => support(t.id, t.name)}>Open</button><button className="btn sm" onClick={() => patch(t.id, { status: t.status === "Active" ? "Suspended" : "Active" })}>{t.status === "Active" ? "Suspend" : "Activate"}</button></div></td></tr>)}</tbody></table>
      <ST>Plans</ST>
      <div className="grid g3">{D.plans.map((p: any) => <div key={p.id} className="card"><h3>{p.id}</h3><div style={{ fontWeight: 800, color: "var(--teal)" }}>{p.price}</div><p className="mt" style={{ fontSize: 12.8 }}>{p.maxTargets} targets · {p.runs} tests / month · {p.users} users</p><p className="muted" style={{ fontSize: 12.5 }}>{p.features}</p></div>)}</div>
      <ST>Isolation models</ST>
      <div className="grid g3">{D.isolationModels.map((m: any) => <div key={m.name} className="card"><h3>{m.name}</h3><p style={{ fontSize: 13 }}>{m.d}</p></div>)}</div>
    </>
  );
}

export function Billing() {
  const { data } = useApi<any>("/api/provider/billing");
  if (!data) return <p className="muted">Loading...</p>;
  const R = data.rows;
  return (
    <>
      <h1 className="pt">Usage & Billing</h1><p className="sub">Tests metered per tenant this month. Prices are <Sim label="ILLUSTRATIVE" />; overage is $25 per test above quota.</p>
      <div className="grid g4"><Kpi v={`$${R.reduce((a: number, r: any) => a + r.invoice, 0).toLocaleString()}`} l="Invoiced this month" c="#0f9488" /><Kpi v={R.reduce((a: number, r: any) => a + r.tests, 0)} l="Tests this month" />
        <Kpi v={R.reduce((a: number, r: any) => a + r.addon_tests, 0)} l="Add-on module tests" /><Kpi v={`$${R.reduce((a: number, r: any) => a + r.overage, 0)}`} l="Overage" /></div>
      <div className="mt"><BarChart w={700} left={100} items={R.map((r: any, i: number) => ({ label: r.tenant.split(" ")[0], v: r.invoice, color: PAL[i % 6], text: `$${r.invoice.toLocaleString()}` }))} /></div>
      <table className="t mt"><tbody><tr><th>Tenant</th><th>Plan</th><th>Status</th><th>Tests (month / quota)</th><th>Add-on tests</th><th>Overage</th><th>Estimated invoice</th></tr>
        {R.map((r: any) => <tr key={r.tenant_id}><td><b>{r.tenant}</b></td><td>{r.plan}</td><td><Tag kind={r.status === "Active" ? "grn" : "red"}>{r.status}</Tag></td><td>{r.tests} / {r.quota}</td><td>{r.addon_tests}</td><td>${r.overage}</td><td><b>${r.invoice.toLocaleString()}</b></td></tr>)}</tbody></table>
      <p className="muted" style={{ fontSize: 12 }}>{data.note}</p>
    </>
  );
}

export function Health() {
  const { data: d } = useApi<any>("/api/provider/health");
  if (!d) return <p className="muted">Loading...</p>;
  return (
    <>
      <h1 className="pt">Platform Health</h1><p className="sub">Workers, agents, target connectors and tenant isolation checks. Mode: <b>{d.mode}</b> <Sim /></p>
      <div className="grid g4">{d.pools.map((p: any) => <div key={p.name} className="card"><b>{p.name}</b><div className="muted" style={{ fontSize: 12 }}>{p.replicas} replicas</div><div className="mt"><Progress pct={p.utilisation} color={p.utilisation > 80 ? "var(--amber)" : undefined} /></div><div style={{ fontSize: 12, marginTop: 4 }}>{p.utilisation}% utilised</div></div>)}</div>
      <ST>Agents</ST><div className="grid g3">{d.agents.map((a: any) => <div key={a.id} className="agentrow" style={{ background: "#fff", border: "1px solid var(--line)" }}><span className="dot done" /><span dangerouslySetInnerHTML={{ __html: a.icon }} /> {a.name}<span className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>{a.status}</span></div>)}</div>
      <ST>Target connectors</ST><div className="grid g4">{d.connectors.map((c: any) => <div key={c.name} className="card"><b>{c.name}</b><div className="muted" style={{ fontSize: 12 }}>{c.types}</div><div className="mt"><Tag kind={c.status === "ready" ? "grn" : "amb"}>{c.status === "ready" ? "contract tests passing" : "add-on module"}</Tag></div></div>)}</div>
      <ST>Tenant isolation checks</ST>
      <table className="t"><tbody><tr><th>Check</th><th>Scope</th><th>Status</th></tr>{d.isolation_checks.map((c: any) => <tr key={c.check}><td>{c.check}</td><td>{c.scope}</td><td><Tag kind="grn">{c.status}</Tag></td></tr>)}</tbody></table>
    </>
  );
}

export function Audit() {
  const [tid, setTid] = useState("");
  const [q, setQ] = useState("");
  const tenants = useApi<any[]>("/api/provider/tenants");
  const { data } = useApi<any[]>(`/api/provider/audit?q=${encodeURIComponent(q)}${tid ? `&tenant_id=${tid}` : ""}`, [q, tid]);
  return (
    <>
      <h1 className="pt">Audit Log</h1><p className="sub">Every sign-in, registration, certification, plan change and support view is recorded.</p>
      <div className="filters">
        <select className="f" value={tid} onChange={(e) => setTid(e.target.value)}><option value="">All tenants</option><option value="-">Platform</option>{(tenants.data || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <input className="f" placeholder="Search actions..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <button className="btn sm" onClick={() => download("pravia_audit_log.json", JSON.stringify(data || [], null, 2))}>⇩ Export</button>
      </div>
      <AuditTable rows={data || []} />
    </>
  );
}

export function Certifications() {
  const { data: d } = useApi<any>("/api/provider/certifications");
  if (!d) return <p className="muted">Loading...</p>;
  const cats = ["A", "B", "C", "D", "E"];
  const TT = TCAT.types as any[];
  return (
    <>
      <h1 className="pt">Certification overview</h1><p className="sub">Assurance status across all tenants and all 27 target types. Platform metadata only: test data, answers and evidence stay in each tenant's vault.</p>
      <div className="grid g5"><Kpi v={d.totals.targets} l="Registered targets" /><Kpi v={d.totals.certifications} l="Scorecards issued" />
        <Kpi v={d.totals.PASS} l="Currently PASS" c="#059669" /><Kpi v={d.totals.WARN} l="PASS with warnings" c="#d97706" /><Kpi v={d.totals.FAIL} l="Currently FAIL" c="#dc2626" /></div>
      <ST>Tenant x category matrix (latest status per target)</ST>
      <table className="t"><tbody><tr><th>Tenant</th><th>Targets</th>{cats.map((c) => <th key={c} style={{ textAlign: "center" }}>{c} · {TCAT.categories.find((x: any) => x.id === c).name}</th>)}</tr>
        {d.matrix.map((r: any) => <tr key={r.tenant_id}><td><b>{r.tenant}</b> {r.status !== "Active" && <Tag kind="red">{r.status}</Tag>}</td><td>{r.targets}</td>
          {cats.map((c) => { const x = r.cells[c]; const n = x.PASS + x.WARN + x.FAIL + x.untested; return <td key={c} style={{ textAlign: "center", fontSize: 12 }}>{n ? <><span style={{ color: "#059669", fontWeight: 700 }}>{x.PASS}</span> / <span style={{ color: "#d97706", fontWeight: 700 }}>{x.WARN}</span> / <span style={{ color: "#dc2626", fontWeight: 700 }}>{x.FAIL}</span></> : <span className="muted">-</span>}</td>; })}</tr>)}</tbody></table>
      <p className="muted" style={{ fontSize: 12 }}>Cells show PASS / WARN / FAIL counts.</p>
      <ST>Coverage of the 27 target types</ST>
      <div className="grid g5">{TT.map((t) => { const x = d.types[t.id]; return <div key={t.id} className="card" style={{ padding: 10 }}><b style={{ fontSize: 12.5 }}>{t.id} {t.name}</b><div className="muted" style={{ fontSize: 11.5 }}>{x ? `${x.targets} target(s): ${x.PASS} pass · ${x.WARN} warn · ${x.FAIL} fail` : "no targets yet"}</div></div>; })}</div>
      <ST>Recent scorecards</ST>
      <table className="t"><tbody><tr><th>Date</th><th>Tenant</th><th>Target</th><th>Type</th><th>Mode</th><th>Score</th><th>Status</th></tr>
        {d.recent.map((c: any) => <tr key={c.id}><td style={{ fontSize: 12 }}>{c.date.slice(0, 10)}</td><td>{c.tenant}</td><td><b>{c.target}</b></td><td>{c.type_id}</td><td>{c.mode}</td><td><b>{c.score}</b></td><td><Tag kind={c.status === "PASS" ? "grn" : c.status === "WARN" ? "amb" : "red"}>{c.status}</Tag></td></tr>)}</tbody></table>
    </>
  );
}
