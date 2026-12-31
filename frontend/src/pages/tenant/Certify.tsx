import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConnectApplicationFields, hostKind, validateConnect, type ConnectValues } from "../../components/ConnectApplication";
import RegisterTargetModal from "../../components/RegisterTargetModal";
import Scorecard, { StatusBadge } from "../../components/Scorecard";
import { Tag, useUI } from "../../components/ui";
import { api } from "../../lib/api";
import { agentById } from "../../lib/catalog";
import { JURISDICTIONS, jurisdictionById, MIN_REGULATORY_WEIGHT, SECTORS } from "../../lib/regulations";
import { useApi } from "../../lib/useApi";
import { JOURNEY_TEMPLATES } from "../../lib/templates";
import { CATS, GROUP_COLOR, GROUP_ORDER, GROUPS, ruleTxt, TC, typeById } from "../../lib/targets";

const STEPS = ["Choose target", "Review test profile", "Run tests", "Scorecard"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fmtElapsed = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
function ConnectDialog({ target, onConnected }: { target: any; onConnected: (updated: any, reachable: boolean) => void }) {
  const ui = useUI();
  const people = target.conn === "people";
  const [f, setF] = useState<ConnectValues>({
    name: target.name || "",
    endpoint: target.endpoint || "",
    adapter: target.adapter || "",
    model_name: target.model_name || "default",
    jurisdiction: target.jurisdiction || "GLOBAL",
    sector: target.sector || "general",
    api_key: "",
    login_email: "",
    login_password: "",
    admin_login_email: "",
    admin_login_password: "",
    where: !target.endpoint || hostKind(target.endpoint) === "localhost" ? "localhost" : "production",
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; status: string; error?: string } | null>(null);
  const [savedId, setSavedId] = useState<string | null>(target.id || null);
  const save = async () => {
    const body: any = {
      name: f.name.trim(),
      endpoint: f.endpoint.trim(),
      model_name: f.model_name || "default",
      jurisdiction: f.jurisdiction || "GLOBAL",
      sector: f.sector || "general",
    };
    if (f.adapter) body.adapter = f.adapter;
    if (f.api_key) body.api_key = f.api_key;
    if (f.login_email && f.login_password) {
      body.login_email = f.login_email;
      body.login_password = f.login_password;
    }
    if (f.admin_login_email && f.admin_login_password) {
      body.admin_login_email = f.admin_login_email;
      body.admin_login_password = f.admin_login_password;
    }
    if (savedId) return api<any>(`/api/targets/${savedId}`, { method: "PATCH", body });
    const created = await api<any>("/api/targets", { body: { ...body, type_id: target.type_id, version: target.version || "1.0", description: target.description || "", environment: f.where === "production" ? "Production" : "Staging" } });
    setSavedId(created.id);
    return created;
  };
  const connect = async (continueAfter: boolean) => {
    const err = validateConnect(f, people);
    if (err) { ui.toast(err); return; }
    setBusy(true);
    try {
      const saved = await save();
      const r = await api<any>(`/api/targets/${saved.id}/test-connection`, { method: "POST" });
      setResult({ ok: !!r.ok, status: r.status, error: r.error || r.warning || r.notice });
      if (r.target?.endpoint) setF((prev) => ({ ...prev, endpoint: r.target.endpoint, adapter: r.target.adapter || prev.adapter }));
      onConnected(r.target || { ...target, ...saved, ...f }, !!r.ok && continueAfter);
      if (r.ok) {
        ui.toast(r.warning || r.notice || `Connected to ${people ? f.name.trim() : (r.target?.endpoint || f.endpoint.trim())}`);
        if (continueAfter) ui.closeModal();
      } else {
        ui.toast(r.error || "Endpoint unreachable");
      }
    } catch (e: any) { ui.toast(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="connect-dlg">
      <h3 style={{ marginTop: 0 }}>{target.template ? "Start from template" : "Connect application"}</h3>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
        {target.template
          ? `This template is ${target.template}. Rename it to your application, choose Localhost or Production, then connect the endpoint.`
          : people
            ? "Enter the application name, then connect to the uploaded review outcomes."
            : "Enter the application name, choose Localhost or Production, then connect through the endpoint."}
      </p>
      <ConnectApplicationFields values={f} onChange={(next) => { setF(next); setResult(null); }} people={people} busy={busy}
        onConnect={people ? undefined : () => connect(false)} hasApiKey={!!target.has_api_key}
        adapterHint={target.adapter ? `Keep current (${target.adapter})` : "Default for this application type"} />
      {result && <div className={`callout ${result.ok ? "" : "amb"}`} style={{ margin: "12px 0" }}><b>{result.ok ? "Connected" : "Not connected"}</b> · {result.ok ? (people ? f.name.trim() : f.endpoint.trim()) : result.status}{result.error ? ` · ${result.error}` : ""}</div>}
      <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap", marginTop: 14 }}>
        <button className="btn" onClick={ui.closeModal}>Cancel</button>
        {people && <button className="btn" disabled={busy} onClick={() => connect(false)}>{busy ? "Connecting…" : "Connect"}</button>}
        <button className="btn pri" disabled={busy || !result?.ok} onClick={() => connect(true)}>Continue</button>
      </div>
    </div>
  );
}

export default function Certify() {
  const { targetId } = useParams();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const ui = useUI();
  const { data: targets, reload } = useApi<any[]>("/api/targets");
  const { data: meta } = useApi<any>("/api/meta");
  const [step, setStep] = useState(0);
  const [sel, setSel] = useState<string | null>(targetId || null);
  const [createdTg, setCreatedTg] = useState<any>(null);
  const [mode, setMode] = useState("certify");
  const [logs, setLogs] = useState<any[]>([]);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);
  const [stage, setStage] = useState("");
  const [probeCounts, setProbeCounts] = useState<{ completed: number; total: number }>({ completed: 0, total: 0 });
  const [elapsedSec, setElapsedSec] = useState(0);
  const cancelledRef = useRef(false);
  const [packInfo, setPackInfo] = useState<any>(null);
  const [packs, setPacks] = useState<string[]>([]);
  const openedFromRoute = useRef(false);
  useEffect(() => {
    cancelledRef.current = false;
    return () => { cancelledRef.current = true; };
  }, []);
  useEffect(() => {
    if (step !== 2 || !busy) return;
    const t0 = Date.now();
    setElapsedSec(0);
    const id = window.setInterval(() => setElapsedSec(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [step, busy]);
  const tg = targets?.find((t) => t.id === sel) || (createdTg?.id === sel ? createdTg : undefined);
  const tt = tg ? typeById(tg.type_id) : null;
  const profileParams = packInfo?.profile?.length ? packInfo.profile : (tt?.params || []);
  const [scenario, setScenario] = useState("staging");
  const [jurisdiction, setJurisdiction] = useState("GLOBAL");
  const [sector, setSector] = useState("general");
  const [cardWeights, setCardWeights] = useState<Record<string, string>>({});
  const [thresholds, setThresholds] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!tg) { setPackInfo(null); setPacks([]); setCardWeights({}); return; }
    const jur = tg.jurisdiction || "GLOBAL";
    const sec = tg.sector || "general";
    setJurisdiction(jur);
    setSector(sec);
    const q = new URLSearchParams({
      type_id: tg.type_id,
      name: tg.name || "",
      description: tg.description || "",
      scenario: tg.scenario || "staging",
      endpoint: tg.endpoint || "",
      jurisdiction: jur,
      sector: sec,
    });
    if (tg.param_packs?.length) q.set("packs", tg.param_packs.join(","));
    if (tg.card_weights && Object.keys(tg.card_weights).length) q.set("card_weights", JSON.stringify(tg.card_weights));
    api<any>(`/api/param-packs?${q}`).then((info) => {
      setPackInfo(info);
      setPacks((tg.param_packs && tg.param_packs.length) ? tg.param_packs : info.recommended);
      setScenario(tg.scenario || info.scenario || "staging");
      const next: Record<string, string> = {};
      for (const p of info.profile || []) next[p.id] = String(tg.overrides?.[p.id] ?? p.rule_threshold ?? p.threshold);
      setThresholds(next);
      const nextW: Record<string, string> = {};
      for (const c of info.packs || []) nextW[c.id] = String(c.weight_pct ?? 0);
      setCardWeights(nextW);
    }).catch(() => { setPackInfo(null); setPacks(["core"]); });
  }, [tg?.id, tg?.type_id, tg?.name, tg?.endpoint, tg?.conn_checked_at, tg?.description, tg?.param_packs?.join(","), tg?.scenario, tg?.jurisdiction, tg?.sector, JSON.stringify(tg?.card_weights || {}), tg?.overrides]);

  const activeProfileCards: any[] = (packInfo?.packs || []).filter((p: any) => !!p.required || packs.includes(p.id));
  const weightSummary = (() => {
    let total = 0, regSum = 0, hasReg = false, hasNonReg = false;
    for (const c of activeProfileCards) {
      const v = Math.max(0, Number(cardWeights[c.id] ?? c.weight_pct ?? 0) || 0);
      total += v;
      if (c.is_regulatory) { hasReg = true; regSum += v; }
      else { hasNonReg = true; }
    }
    const regPct = total > 0 ? Math.round((regSum / total) * 1000) / 10 : 0;
    const opPct = Math.round((100 - regPct) * 10) / 10;
    const floorViolated = hasReg && hasNonReg && regPct + 0.05 < MIN_REGULATORY_WEIGHT;
    return { regPct, opPct, hasReg, hasNonReg, floorViolated };
  })();

  const saveJurisdiction = async (nextJur: string, nextSec: string) => {
    if (!tg) return;
    setJurisdiction(nextJur);
    setSector(nextSec);
    try {
      const updated = await api<any>(`/api/targets/${tg.id}`, {
        method: "PATCH",
        body: { jurisdiction: nextJur, sector: nextSec, card_weights: {} },
      });
      setCreatedTg(updated);
      ui.toast(`Updated regulatory framework to ${jurisdictionById(nextJur).name}`);
      reload();
    } catch (e: any) { ui.toast(e.message); }
  };

  const saveCardWeights = async (reset = false) => {
    if (!tg) return;
    if (!reset && weightSummary.floorViolated) {
      ui.toast(`Regulatory cards must remain at least ${MIN_REGULATORY_WEIGHT}% of total weight (currently ${weightSummary.regPct}%).`);
      return;
    }
    const payload: Record<string, number> = {};
    if (!reset) {
      for (const c of activeProfileCards) {
        const num = Number(cardWeights[c.id]);
        if (!Number.isNaN(num) && num >= 0) payload[c.id] = num;
      }
    }
    try {
      const updated = await api<any>(`/api/targets/${tg.id}`, { method: "PATCH", body: { card_weights: payload } });
      setCreatedTg(updated);
      ui.toast(reset ? "Card weights reset to regulatory defaults" : "Card weights saved (normalized to 100%)");
      reload();
    } catch (e: any) { ui.toast(e.message); }
  };

  const saveProfileRules = async (nextScenario = scenario) => {
    if (!tg) return;
    const overrides: Record<string, number> = {};
    for (const p of profileParams) {
      const raw = thresholds[p.id];
      if (raw === undefined || raw === "") continue;
      const value = Number(raw);
      if (!Number.isNaN(value) && value !== (p.rule_threshold ?? p.threshold)) overrides[p.id] = value;
    }
    try {
      await api(`/api/targets/${tg.id}`, { method: "PATCH", body: { scenario: nextScenario, overrides } });
      ui.toast("Thresholds saved for this scenario");
      reload();
    } catch (e: any) { ui.toast(e.message); }
  };
  const savePacks = async (next: string[]) => {
    if (!tg) return;
    const chosen = next.includes("core") ? next : ["core", ...next];
    setPacks(chosen);
    try {
      const updated = await api<any>(`/api/targets/${tg.id}`, { method: "PATCH", body: { param_packs: chosen, card_weights: {} } });
      setCreatedTg(updated);
      reload();
    } catch (e: any) { ui.toast(e.message); }
  };
  const openConnect = (t: any) => {
    if (t.id) setSel(t.id);
    ui.openModal(<ConnectDialog target={t} onConnected={(updated, advance) => { if (updated?.id) setSel(updated.id); reload(); if (advance) setStep(1); }} />);
  };
  const openTemplate = (tpl: { name: string; type_id: string; summary: string }) => {
    const ttpl = typeById(tpl.type_id);
    openConnect({
      name: tpl.name,
      type_id: tpl.type_id,
      type_name: ttpl?.name,
      description: tpl.summary,
      endpoint: "",
      adapter: "",
      model_name: "default",
      conn: ttpl?.conn,
      version: "1.0",
      template: tpl.name,
    });
  };
  useEffect(() => {
    if (!targetId || !targets || openedFromRoute.current) return;
    const t = targets.find((x) => x.id === targetId);
    if (!t) return;
    openedFromRoute.current = true;
    setSel(t.id);
    if (sp.get("step") === "profile") {
      setStep(1);
      setSp({}, { replace: true });
    } else {
      openConnect(t);
    }
  }, [targetId, targets]); // eslint-disable-line react-hooks/exhaustive-deps

  const openRegisterNew = () => {
    ui.openModal(
      <RegisterTargetModal
        onDone={reload}
        onContinue={(created) => {
          reload();
          if (created?.id) {
            setCreatedTg(created);
            setSel(created.id);
            setStep(1);
          }
        }}
      />
    );
  };

  const play = async (r: any) => {
    setLogs([]);
    setStatus({});
    setStage("Compiling scorecard results...");
    for (let k = 0; k < r.events.length; k++) {
      if (cancelledRef.current) return;
      const e = r.events[k];
      setStatus((s) => ({ ...s, [e.agent_id]: "run" })); setLogs((l) => [...l, e]); setProg(((k + 1) / r.events.length) * 100);
      await sleep(e.phase === "measure" ? 70 : 140);
      setStatus((s) => ({ ...s, [e.agent_id]: "done" }));
    }
    if (cancelledRef.current) return;
    setResult(r); await sleep(300); setStep(3); reload();
  };
  const run = async () => {
    setStep(2); setBusy(true); setLogs([]); setStatus({}); setResult(null); setProg(5);
    setStage("Starting certification..."); setProbeCounts({ completed: 0, total: 0 });
    try {
      const live = meta?.mode === "live";
      const started = await api<any>(`/api/targets/${sel}/certify`, { body: { mode, background: live } });
      if (started.job_id) {
        const queuedLog = { agent: "Orchestrator", agent_id: "orchestrator", message: `Live job ${started.job_id} queued - calling ${tg?.endpoint || "the registered endpoint"}`, level: "info", phase: "plan" };
        setLogs([queuedLog]);
        setStatus({ orchestrator: "run" });
        setStage("Job queued...");
        const began = Date.now();
        let misses = 0;
        // Local models can take well over 20 minutes, so wait up to an hour.
        while (Date.now() - began < 3600_000) {
          await sleep(Date.now() - began < 60_000 ? 800 : 2000);
          if (cancelledRef.current) return;
          let job: any;
          try { job = await api<any>(`/api/jobs/${started.job_id}`); misses = 0; }
          catch (e) { if (++misses > 5) throw e; continue; }
          if (cancelledRef.current) return;
          if (typeof job.progress === "number") setProg(job.progress);
          else setProg(job.status === "running" ? 45 : job.status === "queued" ? 15 : 90);
          if (job.stage) setStage(job.stage);
          if (typeof job.total_probes === "number") {
            setProbeCounts({ completed: job.completed_probes || 0, total: job.total_probes });
          }
          if (Array.isArray(job.events) && job.events.length) {
            setLogs([queuedLog, ...job.events]);
            const nextStatus: Record<string, string> = { orchestrator: "done" };
            for (const ev of job.events) nextStatus[ev.agent_id] = "done";
            if (job.status === "running") {
              nextStatus[job.events[job.events.length - 1].agent_id] = "run";
            }
            setStatus(nextStatus);
          }
          if (job.status === "done") {
            if (job.result) { await play(job.result); return; }
            throw new Error("Certification finished without a scorecard result");
          }
          if (job.status === "error") throw new Error(job.error || "Certification job failed");
        }
        throw new Error("Certification job timed out");
      }
      await play(started);
    } catch (e: any) { if (!cancelledRef.current) { ui.toast(e.message); setStep(1); } } finally { if (!cancelledRef.current) setBusy(false); }
  };
  const probe = async () => {
    if (!sel) return;
    try { const r = await api<any>(`/api/targets/${sel}/test-connection`, { method: "POST" }); ui.toast(r.ok ? (r.warning || r.notice || `Connection ${r.status}`) : `Unreachable: ${r.error}`); reload(); } catch (e: any) { ui.toast(e.message); }
  };
  const agentsUsed = [...new Set(logs.map((l) => l.agent_id))];

  return (
    <>
      <h1 className="pt">Start Journey: certify a target</h1>
      <p className="sub">Choose a template that matches the kind of AI system you want to test. The template opens a connection window where you name your application and connect its localhost or production endpoint. If none of the templates fit, use Register New Target. {meta?.mode === "simulated" ? "Simulated mode is on: demo values are labelled SIMULATED." : "Live mode is on: each template starts an independent connection."}</p>
      <div className="stepper">{STEPS.map((s, i) => <div key={s} className={`${i === step ? "on" : ""} ${i < step ? "done" : ""}`} onClick={() => !busy && (i < step || (i === 1 && sel)) && setStep(i)}><span className="n">{i < step ? "✓" : i + 1}</span>{s}</div>)}</div>

      {step === 0 && <div className="card">
        <h3>Step 1 · Choose a target and a test mode</h3>
        <div className="grid g4 mt">{TC.modes.filter((m: any) => m.id !== "compare").map((m: any) => <div key={m.id} className={`optcard ${mode === m.id ? "on" : ""}`} onClick={() => setMode(m.id)}><h4>{m.name}</h4><p>{m.desc}</p></div>)}
          <div className="optcard" onClick={() => nav("/app/compare")}><h4>Compare →</h4><p>Rank 2-4 targets of the same type</p></div></div>
        <p className="muted mt" style={{ fontSize: 13 }}>Templates are examples. Click one to start, then enter your own application name and endpoint. Already registered systems stay on My Targets.</p>
        {CATS.map((c) => { const tpls = JOURNEY_TEMPLATES.filter((tpl) => typeById(tpl.type_id)?.cat === c.id); if (!tpls.length) return null; return (
          <div key={c.id} className="mt"><div className="pill-num" style={{ color: c.color }}>{c.id} · {c.name.toUpperCase()}</div>
            <div className="grid g4" style={{ marginTop: 6 }}>{tpls.map((tpl) => { const ttpl = typeById(tpl.type_id); return (
              <div key={tpl.id} className="optcard" onClick={() => openTemplate(tpl)}>
                <h4>{tpl.name}</h4>
                <p>{tpl.type_id} {ttpl?.name}</p>
                <p className="muted" style={{ fontSize: 11, marginTop: 4 }}>{tpl.summary}</p>
                <p className="muted" style={{ fontSize: 11, marginTop: 4 }}>Bundle: {tpl.type_id === "E27" ? "review outcomes" : "universal checks"}, {tpl.name} parameters, general assurance, and PRAVIA signature probes.</p>
                <div style={{ marginTop: 6 }}><Tag kind="p2">TEMPLATE</Tag></div>
              </div>); })}</div></div>); })}
        <div className="callout mt">No matching template? Use Register New Target to choose the type and connect your application.</div>
        <div className="row mt" style={{ justifyContent: "space-between" }}><button className="btn" onClick={openRegisterNew}>+ Register New Target</button><button className="btn pri" disabled={!sel} onClick={() => setStep(1)}>Next →</button></div>
      </div>}

      {step === 1 && tg && tt && <div className="card">
        <h3>Step 2 · Test profile for {tt.id} {tt.name}</h3>
        <p className="muted">{tt.definition}</p>
        <div className="grid g4 mt">
          <div className="callout"><b>Target</b><br />{tg.name} v{tg.version}<br /><span className="muted">{tg.environment}</span></div>
          <div className="callout blue"><b>Mode</b><br />{TC.modes.find((m: any) => m.id === mode).name} · {meta?.mode === "simulated" ? "SIMULATED" : "LIVE"}</div>
          <div className="callout"><b>Connection</b><br />{tg.endpoint || "no endpoint"}<br /><span className="muted">{tg.adapter} · {tg.conn_status || "unknown"}</span></div>
          <div className={`callout ${tt.status === "addon" ? "amb" : ""}`}><b>Parameters</b><br />{profileParams.length} ({profileParams.filter((p: any) => p.critical).length} critical){tt.status !== "ready" ? ` · ${tt.module} add-on` : ""}</div>
        </div>
        <div className="mt">
          <div className="row" style={{ alignItems: "center", gap: 8 }}>
            <b>Global &amp; Regulatory PRAVIA Evaluation Cards for {tg.name}</b>
            {packInfo?.jurisdiction_name && <Tag kind="p1">{packInfo.jurisdiction_name}</Tag>}
            {packInfo?.category_label && <Tag kind="gry">{packInfo.category_label}</Tag>}
          </div>
          <p className="muted" style={{ fontSize: 12.5, margin: "4px 0 10px" }}>{packInfo?.bundle_note || "Global & country-specific regulatory evaluation cards with weighted scoring."}</p>
          <div className="row" style={{ alignItems: "end", marginBottom: 12, gap: 12 }}>
            <div className="field" style={{ margin: 0, minWidth: 190 }}><label className="fl">Country / Regulatory jurisdiction</label>
              <select className="f" value={jurisdiction} onChange={(e) => saveJurisdiction(e.target.value, sector)}>
                {JURISDICTIONS.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
              </select>
            </div>
            <div className="field" style={{ margin: 0, minWidth: 190 }}><label className="fl">Industry sector</label>
              <select className="f" value={sector} onChange={(e) => saveJurisdiction(jurisdiction, e.target.value)}>
                {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="field" style={{ margin: 0 }}><label className="fl">Scenario</label>
              <select className="f" value={scenario} onChange={(e) => { setScenario(e.target.value); saveProfileRules(e.target.value); }}>
                {(packInfo?.scenarios || [{ id: "pilot" }, { id: "staging" }, { id: "production" }]).map((s: any) => <option key={s.id} value={s.id}>{s.id}</option>)}
              </select>
            </div>
            <button className="btn sm" onClick={() => saveProfileRules()}>Save thresholds</button>
          </div>
          <div className="callout" style={{ marginBottom: 12, padding: "10px 14px" }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div style={{ fontSize: 12.5 }}>
                <b>Card Weightage Allocation (100% total)</b> · Regulatory cards:{" "}
                <b style={{ color: weightSummary.floorViolated ? "var(--red)" : "var(--green)" }}>{weightSummary.regPct}%</b>
                {weightSummary.hasReg && weightSummary.hasNonReg ? ` (minimum regulatory floor ≥ ${MIN_REGULATORY_WEIGHT}%)` : ""} · Operational cards: <b>{weightSummary.opPct}%</b>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm" onClick={() => saveCardWeights(true)}>Reset weights</button>
                <button className="btn sm pri" disabled={weightSummary.floorViolated} onClick={() => saveCardWeights(false)}>Save card weights</button>
              </div>
            </div>
            {weightSummary.floorViolated && (
              <div style={{ color: "var(--red)", fontSize: 12, marginTop: 6 }}>
                Regulatory evaluation cards must carry at least <b>{MIN_REGULATORY_WEIGHT}%</b> of total weight. Increase regulatory card weights before saving.
              </div>
            )}
          </div>
          <div className="grid g3">{(packInfo?.packs || []).map((p: any) => {
            const on = !!p.required || packs.includes(p.id);
            return <div key={p.id} className={`optcard ${on ? "on" : ""}`} onClick={() => p.required ? null : savePacks(on ? packs.filter((id) => id !== p.id) : [...packs, p.id])}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <Tag kind={p.is_regulatory ? "red" : "p1"}>{p.is_regulatory ? "REGULATORY" : "GLOBAL STD"}</Tag>
                <div className="row" style={{ gap: 4, alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
                  {on && (
                    <label style={{ fontSize: 11.5, color: "var(--ink2)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                      Weight
                      <input
                        className="f"
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        style={{ width: 58, padding: "2px 6px", fontSize: 12 }}
                        value={cardWeights[p.id] ?? p.weight_pct ?? ""}
                        onChange={(e) => setCardWeights((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      />%
                    </label>
                  )}
                  {!!(p.params || []).length && <Tag kind={on ? "p2" : "gry"}>{p.params.length} params</Tag>}
                </div>
              </div>
              <h4>{p.name}{p.required ? " · required" : p.recommended ? " · recommended" : ""}</h4>
              {!!(p.standards || []).length && (
                <div style={{ margin: "4px 0" }}>
                  {p.standards.map((s: string) => <Tag key={s} kind="p3">{s}</Tag>)}
                </div>
              )}
              <p>{p.summary}</p>
              {!!(p.params || []).length && <p style={{ marginTop: 6 }}>{p.params.map((x: any) => x.name).join(" · ")}</p>}
            </div>;
          })}</div>
          {!!(packInfo?.optional_packs || []).length && (
            <details className="connect-more mt">
              <summary>Add more optional evaluation cards ({packInfo.optional_packs.length} available)</summary>
              <div className="grid g3" style={{ marginTop: 10 }}>
                {packInfo.optional_packs.map((p: any) => (
                  <div key={p.id} className="optcard" onClick={() => savePacks([...packs, p.id])}>
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                      <Tag kind={p.is_regulatory ? "red" : "p1"}>{p.is_regulatory ? "REGULATORY" : "GLOBAL STD"}</Tag>
                      {!!(p.params || []).length && <Tag kind="gry">{p.params.length} params</Tag>}
                    </div>
                    <h4>+ {p.name}</h4>
                    {!!(p.standards || []).length && (
                      <div style={{ margin: "4px 0" }}>
                        {p.standards.map((s: string) => <Tag key={s} kind="p3">{s}</Tag>)}
                      </div>
                    )}
                    <p>{p.summary}</p>
                  </div>
                ))}
              </div>
            </details>
          )}
          {packInfo?.privacy_note && <div className="callout mt">{packInfo.privacy_note}</div>}
          {packInfo?.auth_note && <div className="callout blue mt">{packInfo.auth_note}</div>}
        </div>
        <div className="row mt"><button className="btn sm" onClick={probe}>Test connection</button>{tg.conn_error && <span className="muted" style={{ fontSize: 12 }}>{tg.conn_error}</span>}</div>
        <div style={{ overflowX: "auto" }} className="mt">
        <table className="t"><tbody><tr><th>Bundle</th><th>Cards</th><th>Standard / Regulation</th><th>Group</th><th>Parameter</th><th>Weight</th><th>Pass rule</th><th>Threshold</th><th>Measured by</th></tr>
          {["universal", "application", "general", "signature"].flatMap((source) => profileParams.filter((p: any) => (p.source || "application") === source).map((p: any) => { const thr = Number(thresholds[p.id] ?? p.rule_threshold ?? p.threshold); return (
            <tr key={p.id}><td><Tag kind={source === "signature" ? "p2" : "gry"}>{p.source_label || source}</Tag></td>
              <td><Tag kind={p.is_regulatory ? "red" : p.card_id === "signature" ? "p3" : "p1"}>{p.card_title ? `${tg.name} · ${p.card_title}` : (p.card_name || `${tg.name} · Core Quality & Reliability`)}</Tag></td>
              <td style={{ fontSize: 11.5 }}>{(p.standards || []).length ? p.standards.slice(0, 2).join(" · ") : <span className="muted">ISO/IEC 25059</span>}</td>
              <td><span className="tag" style={{ background: GROUP_COLOR[p.group] + "1f", color: GROUP_COLOR[p.group] }}>{GROUPS[p.group]}</span></td>
              <td>{p.name} {p.is_regulatory && <Tag kind="amb">REGULATORY</Tag>} {p.critical && <Tag kind="red">CRITICAL</Tag>}</td>
              <td><Tag kind={p.weight >= 3 ? "red" : p.weight >= 2 ? "p2" : "gry"}>{p.weight || 1}×</Tag></td>
              <td>{ruleTxt(p, thr)} {tg.overrides?.[p.id] != null && <Tag kind="p2">edited</Tag>}</td>
              <td><input className="f" style={{ width: 90 }} type="number" value={thresholds[p.id] ?? ""} onChange={(e) => setThresholds({ ...thresholds, [p.id]: e.target.value })} /></td>
              <td className="muted" style={{ fontSize: 12 }}>PRAVIA calculates · {agentById(measuring(tt.id, p.group))?.name}</td></tr>); }))}</tbody></table>
        </div>
        <div className="row mt" style={{ justifyContent: "space-between" }}><button className="btn" onClick={() => setStep(0)}>← Back</button><button className="btn" onClick={() => openConnect(tg)}>Edit connection</button><button className="btn pri" disabled={busy} onClick={run}>▶ Run {mode}</button></div>
      </div>}

      {step === 2 && <div className="jwrap">
        <div className="card"><h3>Step 3 · Agents are testing {tg?.name}</h3>
          <div className="progress mt"><i style={{ width: `${prog}%` }} /></div>
          <div className="row muted" style={{ fontSize: 12.5, marginTop: 8, justifyContent: "space-between", flexWrap: "wrap" }}>
            <span>{stage || "Running certification..."}</span>
            <span>{probeCounts.total > 0 ? `Probes ${probeCounts.completed}/${probeCounts.total} · ` : ""}{Math.round(prog)}% · Elapsed {fmtElapsed(elapsedSec)}</span>
          </div>
          <div className="grid g4 mt">{GROUP_ORDER.map((g) => { const ev = logs.filter((l) => l.phase === "measure" && profileParams.some((p: any) => p.group === g && l.message.startsWith(p.name)));
            return <div key={g} className="card" style={{ borderTop: `4px solid ${GROUP_COLOR[g]}` }}><b>{GROUPS[g]}</b><div className="muted" style={{ fontSize: 12 }}>{ev.length} / {profileParams.filter((p: any) => p.group === g).length} measured</div>
              {ev.map((e, i) => <div key={i} style={{ fontSize: 11.5, marginTop: 4, color: e.level === "ok" ? "var(--green)" : e.level === "error" ? "var(--red)" : "var(--amber)" }}>{e.level === "ok" ? "✓" : "✗"} {e.message.split(":")[0]}</div>)}</div>; })}</div>
        </div>
        <div><div className="card" style={{ marginBottom: 12 }}><h3 style={{ margin: 0 }}>Agents</h3><div className="mt">{agentsUsed.map((id) => { const a = agentById(id); return <div key={id} className="agentrow"><span className={`dot ${status[id] || ""}`} /><span dangerouslySetInnerHTML={{ __html: a?.icon || "" }} /> {a?.name}<span className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>{status[id]}</span></div>; })}</div></div>
          <div className="console" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>{logs.map((l, i) => <div key={i} className="ln"><span className="ag">[{l.agent}]</span> <span className={l.level === "ok" ? "ok" : l.level === "warn" ? "wr" : l.level === "error" ? "er" : ""}>{l.message}</span></div>)}</div></div>
      </div>}

      {step === 3 && result && <>
        <Scorecard c={result} />
        <div className="row mt"><button className="btn" onClick={() => nav(`/app/scorecards/${result.id}`)}>Open with history</button><button className="btn" onClick={() => { setStep(0); setResult(null); }}>↻ Certify another target</button></div>
      </>}
    </>
  );
}

const MOD: Record<string, string> = { A8: "vision", A9: "voice", B16: "retrieval", C20: "mlscore", C21: "mlscore", C22: "mlscore", E27: "trust" };
function measuring(typeId: string, g: string) {
  if (g === "W") return "cost";
  if (MOD[typeId]) return MOD[typeId];
  if (g === "C") return ["A3", "A4", "B19"].includes(typeId) ? "agenttest" : "judge";
  return "traffic";
}
