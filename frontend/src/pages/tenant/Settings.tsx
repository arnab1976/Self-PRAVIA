import { useState } from "react";
import { Dot, NoDot, ST, useUI } from "../../components/ui";
import { api } from "../../lib/api";
import { D } from "../../lib/catalog";
import { useApi } from "../../lib/useApi";

function InviteForm({ onDone }: { onDone: () => void }) {
  const ui = useUI();
  const [f, setF] = useState({ name: "", email: "", tenant_role: D.roles[0].role });
  const [err, setErr] = useState("");
  const submit = async () => {
    try { const r = await api<any>("/api/tenant/users", { body: f }); ui.closeModal(); ui.toast(`Invited ${f.email}. ${r.note}`); onDone(); } catch (e: any) { setErr(e.message); }
  };
  return (
    <>
      <h3 style={{ marginTop: 0 }}>Invite user</h3>
      <div className="field"><label className="fl">Name</label><input className="f" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="field"><label className="fl">Email</label><input className="f" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div className="field"><label className="fl">Role</label><select className="f" value={f.tenant_role} onChange={(e) => setF({ ...f, tenant_role: e.target.value })}>{D.roles.map((r: any) => <option key={r.role}>{r.role}</option>)}</select></div>
      <div style={{ color: "var(--red)", fontSize: 12.5, minHeight: 16 }}>{err}</div>
      <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn" onClick={ui.closeModal}>Cancel</button><button className="btn pri" onClick={submit}>Invite</button></div>
    </>
  );
}

export default function Settings() {
  const ui = useUI();
  const { data: d, reload } = useApi<any>("/api/tenant/settings");
  if (!d) return <p className="muted">Loading...</p>;
  const t = d.tenant, p = d.plan;
  const perms = [...new Set(D.roles.flatMap((r: any) => r.perms))] as string[];
  const newKey = async () => { const r = await api<any>("/api/tenant/keys", { method: "POST" }); ui.openModal(<><h3 style={{ marginTop: 0 }}>New API key</h3><p>Copy it now - it will not be shown again.</p><pre className="code">{r.key}</pre><p className="muted" style={{ fontSize: 12 }}>{r.note}</p><div className="row" style={{ justifyContent: "flex-end" }}><button className="btn pri" onClick={ui.closeModal}>Done</button></div></>); reload(); };
  const iso = D.isolationModels.find((m: any) => m.name === t.isolation);
  return (
    <>
      <h1 className="pt">Users & Settings</h1><p className="sub">Manage who can use this workspace, what they can do, and how your data is isolated.</p>
      <div className="grid g2">
        <div><ST>Users</ST>
          <table className="t"><tbody><tr><th>Name</th><th>Email</th><th>Role</th></tr>{d.users.map((u: any) => <tr key={u.email}><td><b>{u.name}</b></td><td>{u.email}</td><td><span className="tag gry">{u.role}</span></td></tr>)}</tbody></table>
          <button className="btn sm mt" onClick={() => ui.openModal(<InviteForm onDone={reload} />)}>+ Invite user</button> <span className="muted" style={{ fontSize: 12 }}>{d.users.length} / {p.users} seats</span>
        </div>
        <div><ST>Plan, region & isolation</ST>
          <div className="card"><dl className="kv"><dt>Plan</dt><dd><b>{p.id}</b> · {p.price}</dd><dt>Limits</dt><dd>{p.maxTargets} targets, {p.runs} tests / month, {p.users} users</dd><dt>Region</dt><dd>{t.region}</dd><dt>Isolation</dt><dd>{t.isolation}<div className="muted" style={{ fontSize: 12 }}>{iso?.d}</div></dd><dt>Tenant ID</dt><dd><code>{t.id}</code></dd></dl></div>
          <ST>API keys</ST>
          <div className="card">{d.keys.length ? d.keys.map((k: any) => <div key={k.masked} className="row" style={{ justifyContent: "space-between", fontSize: 12.5, padding: "4px 0" }}><code>{k.masked}</code><span className="muted">{k.created}</span></div>) : <span className="muted">No keys yet</span>}
            <div><button className="btn sm mt" onClick={newKey}>Generate key</button></div><p className="muted" style={{ fontSize: 11.5 }}>Use keys for the CLI and CI/CD gates. Production: stored in HashiCorp Vault.</p></div>
        </div>
      </div>
      <ST>Roles & permissions</ST>
      <table className="t"><tbody><tr><th>Role</th>{perms.map((x) => <th key={x} style={{ textAlign: "center" }}>{x}</th>)}</tr>
        {D.roles.map((r: any) => <tr key={r.role}><td><b>{r.role}</b></td>{perms.map((x) => <td key={x} style={{ textAlign: "center" }}>{r.perms.includes(x) ? <Dot /> : <NoDot />}</td>)}</tr>)}</tbody></table>
    </>
  );
}
