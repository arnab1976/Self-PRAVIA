import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart } from "../../components/charts";
import { Kpi, PageTitle, Progress, Sim, ST, Tag, useUI } from "../../components/ui";
import { api, download, getSession, setSession } from "../../lib/api";
import { D } from "../../lib/catalog";
import { useApi } from "../../lib/useApi";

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
      <PageTitle title="Provider Console" sub={<>Operate the PRAVIA platform across all tenants. Tenant data stays isolated; this view shows platform-level metadata. <Sim /></>}
        right={<><button className="btn" onClick={reset}>↻ Reset demo data</button><button className="btn pri" onClick={() => ui.openModal(<NewTenant onDone={reload} />)}>+ Create tenant</button></>} />
      <div className="grid g5">
        <Kpi v={`${d.active} / ${d.total}`} l="Active tenants" /><Kpi v={d.users} l="Tenant users" /><Kpi v={d.runs} l="Evaluation runs (all time)" />
        <Kpi v={`${(d.gate_pass_rate * 100).toFixed(0)}%`} l="Target gate pass rate" c="#059669" /><Kpi v={`$${d.mrr.toLocaleString()}`} l="Monthly recurring revenue (illustrative)" c="#0f9488" />
      </div>
      <div className="grid g2 mt">
        <div><ST>Runs by tenant</ST><BarChart left={100} items={d.tenants.map((t: any, i: number) => ({ label: t.name.split(" ")[0], v: t.runs_total, color: PAL[i % 6], text: `${t.runs_total} runs` }))} /></div>
        <div><ST>Engines tested across tenants</ST><BarChart left={110} items={d.engines.map((e: any, i: number) => ({ label: e.name, v: e.runs, color: PAL[i % 6], text: `${e.runs} runs` }))} /></div>
      </div>
      <ST>Tenants at a glance</ST>
      <div className="grid g4">{d.tenants.map((t: any) => (
        <div key={t.id} className="card"><div className="row" style={{ justifyContent: "space-between" }}><b>{t.name}</b><Tag kind={t.status === "Active" ? "grn" : "red"}>{t.status}</Tag></div>
          <div className="muted" style={{ fontSize: 12 }}>{t.industry} · {t.plan} · {t.region}</div>
          <div className="mt" style={{ fontSize: 12 }}>Runs this month: <b>{t.runs_month} / {t.quota}</b></div><div className="mt"><Progress pct={(t.runs_month / t.quota) * 100} /></div>
          <div className="row mt"><button className="btn sm" onClick={() => support(t.id, t.name)}>Open workspace</button></div></div>))}</div>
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
      <PageTitle title="Tenants" sub="Onboard organisations, set plan, region and isolation model, suspend or reactivate, or open an audited support view." right={<button className="btn pri" onClick={() => ui.openModal(<NewTenant onDone={reload} />)}>+ Create tenant</button>} />
      <table className="t"><tbody><tr><th>Tenant</th><th>Industry</th><th>Plan</th><th>Region</th><th>Isolation</th><th>Users</th><th>Runs (month / quota)</th><th>Status</th><th>Actions</th></tr>
        {(data || []).map((t) => <tr key={t.id}><td><b>{t.name}</b><div className="muted" style={{ fontSize: 11 }}>{t.id} · since {t.created}</div></td><td>{t.industry}</td>
          <td><select className="f" value={t.plan} onChange={(e) => patch(t.id, { plan: e.target.value })}>{D.plans.map((p: any) => <option key={p.id}>{p.id}</option>)}</select></td>
          <td>{t.region}</td><td style={{ fontSize: 12 }}>{t.isolation}</td><td>{t.users}</td><td>{t.runs_month} / {t.quota}</td><td><Tag kind={t.status === "Active" ? "grn" : "red"}>{t.status}</Tag></td>
          <td><div className="row"><button className="btn sm" onClick={() => support(t.id, t.name)}>Open</button><button className="btn sm" onClick={() => patch(t.id, { status: t.status === "Active" ? "Suspended" : "Active" })}>{t.status === "Active" ? "Suspend" : "Activate"}</button></div></td></tr>)}</tbody></table>
      <ST>Plans</ST>
      <div className="grid g3">{D.plans.map((p: any) => <div key={p.id} className="card"><h3>{p.id}</h3><div style={{ fontWeight: 800, color: "var(--teal)" }}>{p.price}</div><p className="mt" style={{ fontSize: 12.8 }}>{p.runs} runs / month · {p.targets} targets · {p.users} users</p><p className="muted" style={{ fontSize: 12.5 }}>{p.features}</p></div>)}</div>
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
      <h1 className="pt">Usage & Billing</h1><p className="sub">Metered per tenant. Prices and usage are <Sim label="ILLUSTRATIVE / SIMULATED" />. {data.note}</p>
      <div className="grid g4"><Kpi v={`$${R.reduce((a: number, r: any) => a + r.invoice, 0).toLocaleString()}`} l="Invoiced this month" c="#0f9488" /><Kpi v={R.reduce((a: number, r: any) => a + r.runs, 0)} l="Runs this month" />
        <Kpi v={`${R.reduce((a: number, r: any) => a + r.gpu_hours, 0).toFixed(1)} h`} l="GPU hours consumed" /><Kpi v={`${(R.reduce((a: number, r: any) => a + r.judge_calls, 0) / 1000).toFixed(1)}k`} l="Judge calls" /></div>
      <div className="mt"><BarChart w={700} left={100} items={R.map((r: any, i: number) => ({ label: r.tenant.split(" ")[0], v: r.invoice, color: PAL[i % 6], text: `$${r.invoice.toLocaleString()}` }))} /></div>
      <table className="t mt"><tbody><tr><th>Tenant</th><th>Plan</th><th>Status</th><th>Runs (month)</th><th>GPU hours</th><th>Judge calls</th><th>Overage</th><th>Estimated invoice</th></tr>
        {R.map((r: any) => <tr key={r.tenant_id}><td><b>{r.tenant}</b></td><td>{r.plan}</td><td><Tag kind={r.status === "Active" ? "grn" : "red"}>{r.status}</Tag></td><td>{r.runs} / {r.quota}</td><td>{r.gpu_hours}</td><td>{r.judge_calls.toLocaleString()}</td><td>${r.overage}</td><td><b>${r.invoice.toLocaleString()}</b></td></tr>)}</tbody></table>
    </>
  );
}

export function Health() {
  const { data: d } = useApi<any>("/api/provider/health");
  if (!d) return <p className="muted">Loading...</p>;
  return (
    <>
      <h1 className="pt">Platform Health</h1><p className="sub">Workers, agents, adapters and tenant isolation checks. Mode: <b>{d.mode}</b> <Sim /></p>
      <div className="grid g4">{d.pools.map((p: any) => <div key={p.name} className="card"><b>{p.name}</b><div className="muted" style={{ fontSize: 12 }}>{p.replicas} replicas</div><div className="mt"><Progress pct={p.utilisation} color={p.utilisation > 80 ? "var(--amber)" : undefined} /></div><div style={{ fontSize: 12, marginTop: 4 }}>{p.utilisation}% utilised</div></div>)}</div>
      <ST>Agents</ST><div className="grid g4">{d.agents.map((a: any) => <div key={a.id} className="agentrow" style={{ background: "#fff", border: "1px solid var(--line)" }}><span className="dot done" />{a.name}<span className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>{a.status}</span></div>)}</div>
      <ST>Engine adapters</ST><div className="grid g4">{d.adapters.map((a: any) => <div key={a.key} className="card"><b>{a.name}</b><div className="muted" style={{ fontSize: 12 }}>key: {a.key}</div><Tag kind="grn">{a.status}</Tag></div>)}</div>
      <ST>Tenant isolation checks</ST>
      <table className="t"><tbody><tr><th>Check</th><th>Status</th></tr>{d.isolation_checks.map((c: any) => <tr key={c.check}><td>{c.check}</td><td><Tag kind="grn">{c.status}</Tag></td></tr>)}</tbody></table>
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
      <h1 className="pt">Audit Log</h1><p className="sub">Every sign-in, run, plan change and support view is recorded.</p>
      <div className="filters">
        <select className="f" value={tid} onChange={(e) => setTid(e.target.value)}><option value="">All tenants</option><option value="-">Platform</option>{(tenants.data || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <input className="f" placeholder="Search actions..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <button className="btn sm" onClick={() => download("pravia_audit_log.json", JSON.stringify(data || [], null, 2))}>⇩ Export</button>
      </div>
      <AuditTable rows={data || []} />
    </>
  );
}
