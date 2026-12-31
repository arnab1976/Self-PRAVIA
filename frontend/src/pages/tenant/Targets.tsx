import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import RegisterTargetModal from "../../components/RegisterTargetModal";
import { StatusBadge } from "../../components/Scorecard";
import { Chips, PageTitle, Tag, useUI } from "../../components/ui";
import { api } from "../../lib/api";
import { JURISDICTIONS, jurisdictionById, SECTORS } from "../../lib/regulations";
import { useApi } from "../../lib/useApi";
import { CATS, scoreColor, typeById } from "../../lib/targets";

function EditTarget({ t, onDone }: { t: any; onDone: () => void }) {
  const ui = useUI();
  const [f, setF] = useState({ name: t.name, version: t.version, endpoint: t.endpoint, environment: t.environment, monitor: t.monitor, adapter: t.adapter || "", model_name: t.model_name || "default", jurisdiction: t.jurisdiction || "GLOBAL", sector: t.sector || "general", api_key: "" });
  const save = async () => {
    try {
      const body: any = { name: f.name, version: f.version, endpoint: f.endpoint, environment: f.environment, monitor: f.monitor, adapter: f.adapter, model_name: f.model_name, jurisdiction: f.jurisdiction, sector: f.sector };
      if (f.api_key) body.api_key = f.api_key;
      await api(`/api/targets/${t.id}`, { method: "PATCH", body });
      ui.closeModal(); ui.toast("Target updated"); onDone();
    } catch (e: any) { ui.toast(e.message); }
  };
  const inp = (k: keyof typeof f, l: string) => <div className="field"><label className="fl">{l}</label><input className="f" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  return (
    <div style={{ minWidth: "min(620px, 90vw)" }}>
      <h3 style={{ marginTop: 0 }}>Edit target</h3>
      <p className="muted" style={{ fontSize: 12.5 }}>Changing the version and running a <b>Regression</b> test compares the new version with the last passing scorecard.</p>
      <div className="grid g2">{inp("name", "Name")}{inp("version", "Version")}</div>{inp("endpoint", "Endpoint")}
      <div className="grid g2">
        <div className="field"><label className="fl">Country / Regulatory jurisdiction</label><select className="f" value={f.jurisdiction} onChange={(e) => setF({ ...f, jurisdiction: e.target.value })}>{JURISDICTIONS.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}</select></div>
        <div className="field"><label className="fl">Industry sector</label><select className="f" value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })}>{SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      </div>
      <div className="grid g2">{inp("adapter", "Adapter")}{inp("model_name", "Model / deployment")}</div>
      <div className="field"><label className="fl">API key {t.has_api_key ? "(leave blank to keep the stored key)" : ""}</label><input className="f" type="password" value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} /></div>
      <div className="grid g2">
        <div className="field"><label className="fl">Environment</label><select className="f" value={f.environment} onChange={(e) => setF({ ...f, environment: e.target.value })}>{["Pilot", "Staging", "Production"].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div className="field"><label className="fl">Monitoring</label><select className="f" value={f.monitor} onChange={(e) => setF({ ...f, monitor: e.target.value })}><option value="off">Off</option><option value="weekly">Weekly re-test</option><option value="monthly">Monthly re-test</option></select></div>
      </div>
      <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn" onClick={ui.closeModal}>Cancel</button><button className="btn pri" onClick={save}>Save changes</button></div>
    </div>
  );
}

export default function Targets() {
  const ui = useUI();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { data, reload } = useApi<any[]>("/api/targets");
  const sum = useApi<any>("/api/assurance/summary");
  const [cat, setCat] = useState("All");
  const [st, setSt] = useState("All");
  const [selected, setSelected] = useState<string[]>([]);
  const open = (type?: string) => ui.openModal(<RegisterTargetModal initialType={type} onDone={() => { reload(); sum.reload(); }} />);
  useEffect(() => {
    const r = sp.get("register"), c = sp.get("cat");
    if (c) setCat(c);
    if (r) open(typeById(r) ? r : undefined);
    if (r || c) setSp({});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const confirmDelete = (t: any) => {
    ui.openModal(
      <div style={{ maxWidth: 460 }}>
        <h3 style={{ marginTop: 0 }}>Permanently delete target?</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          This will permanently delete <b>{t.name}</b> (v{t.version} · {t.endpoint || "no endpoint"}) along with all of its certification scorecards and job history. This action cannot be undone.
        </p>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn" onClick={ui.closeModal}>Cancel</button>
          <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={async () => {
            try {
              await api(`/api/targets/${t.id}`, { method: "DELETE" });
              setSelected((prev) => prev.filter((id) => id !== t.id));
              ui.closeModal();
              ui.toast(`Permanently deleted ${t.name}`);
              reload();
              sum.reload();
            } catch (e: any) { ui.toast(e.message); }
          }}>Delete permanently</button>
        </div>
      </div>
    );
  };
  const probe = async (t: any) => {
    try { const r = await api<any>(`/api/targets/${t.id}/test-connection`, { method: "POST" }); ui.toast(r.ok ? `Connection ${r.status}` : `Unreachable: ${r.error}`); reload(); } catch (e: any) { ui.toast(e.message); }
  };
  const rows = (data || []).filter((t) => (cat === "All" || t.category === cat) && (st === "All" || (t.last_status || "untested") === st));
  const visibleIds = rows.map((t) => t.id);
  const selectedVisible = selected.filter((id) => visibleIds.includes(id));
  const allChecked = visibleIds.length > 0 && selectedVisible.length === visibleIds.length;
  const toggleOne = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleAll = () => setSelected(allChecked ? [] : visibleIds);

  const confirmBulkDelete = () => {
    const ids = selectedVisible;
    if (!ids.length) return;
    ui.openModal(
      <div style={{ maxWidth: 460 }}>
        <h3 style={{ marginTop: 0 }}>Permanently delete {ids.length} target(s)?</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          This will permanently delete <b>{ids.length}</b> selected target(s) along with all of their certification scorecards and job history in one shot. This action cannot be undone.
        </p>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn" onClick={ui.closeModal}>Cancel</button>
          <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={async () => {
            try {
              const r = await api<{ ok: boolean; deleted: number }>("/api/targets/bulk-delete", { body: { ids } });
              setSelected([]);
              ui.closeModal();
              ui.toast(`Permanently deleted ${r.deleted} target(s)`);
              reload();
              sum.reload();
            } catch (e: any) { ui.toast(e.message); }
          }}>Delete {ids.length} permanently</button>
        </div>
      </div>
    );
  };

  return (
    <>
      <PageTitle title="My Targets" sub={<>Your registered AI systems, each placed in exactly one target type. {sum.data && <b>{sum.data.targets} / {sum.data.limit} targets on your plan · {sum.data.types_covered} of 27 types covered</b>}</>}
        right={<>
          {selectedVisible.length > 0 && (
            <>
              <button className="btn" onClick={() => setSelected([])}>Clear ({selectedVisible.length})</button>
              <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={confirmBulkDelete}>Delete selected ({selectedVisible.length})</button>
            </>
          )}
          <button className="btn" onClick={() => nav("/app/catalog")}>Target Catalog</button>
          <button className="btn pri" onClick={() => open()}>+ Register target</button>
        </>} />
      <div className="filters"><Chips value={cat} onChange={setCat} items={[{ v: "All", l: "All categories" }, ...CATS.map((c) => ({ v: c.id, l: `${c.id} · ${c.name}` }))]} /></div>
      <div className="filters"><Chips value={st} onChange={setSt} items={["All", "PASS", "WARN", "FAIL", "INCOMPLETE", "untested"].map((v) => ({ v, l: v === "WARN" ? "Warnings" : v === "untested" ? "Not tested" : v === "INCOMPLETE" ? "Incomplete" : v }))} /></div>
      <table className="t"><tbody>
        <tr>
          <th style={{ width: 34, textAlign: "center" }}>
            <input type="checkbox" aria-label="Select all targets" checked={allChecked} onChange={toggleAll} style={{ cursor: "pointer" }} />
          </th>
          <th>Target</th><th>Type</th><th>Connection</th><th>Version · env</th><th>Latest status</th><th>Score</th><th>Monitoring</th><th>Actions</th></tr>
        {rows.map((t) => { const c = CATS.find((k) => k.id === t.category); const checked = selectedVisible.includes(t.id); return (
          <tr key={t.id} style={checked ? { background: "#fef2f2" } : undefined}>
            <td style={{ textAlign: "center" }}>
              <input type="checkbox" aria-label={`Select ${t.name}`} checked={checked} onChange={() => toggleOne(t.id)} style={{ cursor: "pointer" }} />
            </td>
            <td><b>{t.name}</b> <Tag kind="p1">{jurisdictionById(t.jurisdiction).short}</Tag><div className="muted" style={{ fontSize: 11 }}>{t.endpoint || "no endpoint"}</div></td>
            <td><span className="tag" style={{ background: c.color + "1f", color: c.color }}>{t.type_id}</span> {t.type_name}{t.module_status === "addon" && <div><Tag kind="amb">add-on</Tag></div>}</td>
            <td><Tag kind={t.conn_status === "reachable" ? "grn" : t.conn_status === "unreachable" ? "red" : "gry"}>{(t.conn_status || "unknown").toUpperCase()}</Tag><div className="muted" style={{ fontSize: 11 }}>{t.adapter} · {t.conn}</div></td>
            <td>v{t.version} · {t.environment}</td><td><StatusBadge s={t.last_cert_id && !t.last_simulated ? t.last_status : null} small />{t.last_simulated && t.last_cert_id ? <div><Tag kind="amb">SIMULATED</Tag></div> : null}</td>
            <td><b style={{ color: scoreColor(t.last_score) }}>{t.last_cert_id && !t.last_simulated ? (t.last_score ?? "-") : "-"}</b></td><td>{t.monitor === "off" ? <span className="muted">off</span> : <Tag kind="p2">{t.monitor}</Tag>}</td>
            <td><div className="row" style={{ flexWrap: "nowrap" }}><button className="btn sm pri" onClick={() => nav(`/app/certify/${t.id}`)}>Certify</button>
              <button className="btn sm" onClick={() => probe(t)}>Test connection</button>
              {t.last_cert_id && <button className="btn sm" onClick={() => nav(`/app/scorecards/${t.last_cert_id}`)}>Scorecard</button>}
              <button className="btn sm" onClick={() => ui.openModal(<EditTarget t={t} onDone={reload} />)}>Edit</button>
              <button
                className="btn sm"
                style={{ color: "var(--red)", borderColor: "rgba(220,38,38,.35)" }}
                title={selectedVisible.length > 1 ? `Delete all ${selectedVisible.length} selected targets` : `Delete ${t.name}`}
                onClick={() => (selectedVisible.length > 1 ? confirmBulkDelete() : confirmDelete(t))}
              >
                {selectedVisible.length > 1 ? `Delete (${selectedVisible.length})` : "Delete"}
              </button></div></td></tr>); })}
        {!rows.length && <tr><td colSpan={9} className="muted">No targets match. Register one, or open the Target Catalog.</td></tr>}
      </tbody></table>
    </>
  );
}
