import { useNavigate } from "react-router-dom";
import { H } from "../../components/ui";
import { D } from "../../lib/catalog";
import { useSession } from "../../lib/useSession";
import ArchDiagram from "./ArchDiagram";

const Acr = ({ light }: { light?: boolean }) => (
  <span className={light ? "acrL" : "acr"}><b>P</b>erformance, <b>R</b>eliability &amp; <b>A</b>ssurance <b>V</b>alidation for <b>I</b>nference &amp; <b>A</b>gents</span>
);
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
const COLORS = ["#0f9488", "#2563eb", "#7c3aed", "#d97706", "#16a34a", "#db2777", "#0891b2"];

export default function Landing() {
  const s = useSession();
  const nav = useNavigate();
  const start = () => nav(s ? (s.role === "provider" && !s.viewAs ? "/app/provider/console" : "/app/dashboard") : "/login");
  return (
    <div id="landing">
      <div className="lnav">
        <div className="brand" style={{ border: 0, padding: 0, margin: 0 }}><div className="logo">PV</div><div><b>PRAVIA</b><span>Evidence-grade assurance for every AI engine and agent</span></div></div>
        <div className="row" style={{ marginLeft: "auto", gap: 18 }}>
          {[["purpose", "Purpose"], ["vision", "Vision"], ["objectives", "Objectives"], ["reqs", "Requirements"], ["arch", "Architecture"], ["roadmapL", "Roadmap"], ["benefits", "Benefits"], ["tenancy", "Multi-tenant"]].map(([id, l]) => <span key={id} className="lk" onClick={() => scrollTo(id)}>{l}</span>)}
          <button className="btn pri" onClick={start}>{s ? "Open my workspace →" : "▶ Start Journey"}</button>
        </div>
      </div>

      <div className="lhero"><div className="in"><div>
        <div style={{ fontSize: 13, letterSpacing: ".06em", color: "#cbd5e1", fontWeight: 600 }}><Acr /></div>
        <h1>Evidence-grade assurance for every AI engine and agent.</h1>
        <p style={{ fontSize: 18, color: "#e2e8f0", marginBottom: 10 }}>Prove your AI is right, fast, reliable and worth the money.</p>
        <p>{D.meta.oneLiner}</p>
        <div className="row" style={{ marginTop: 26, gap: 12 }}>
          <button className="btn pri bigbtn" onClick={start}>▶&nbsp; Start Journey</button>
          <button className="btn bigbtn" style={{ background: "rgba(255,255,255,.08)", color: "#fff", borderColor: "rgba(255,255,255,.25)" }} onClick={() => scrollTo("arch")}>See how it works</button>
        </div>
        <div className="row" style={{ marginTop: 26, gap: 22, color: "#94a3b8", fontSize: 12.5 }}>
          <span><b style={{ color: "#fff", fontSize: 18 }}>8</b> use cases</span><span><b style={{ color: "#fff", fontSize: 18 }}>{D.agents.length}</b> agents</span>
          <span><b style={{ color: "#fff", fontSize: 18 }}>7</b> engines testable</span><span><b style={{ color: "#fff", fontSize: 18 }}>4</b> releases / 30 weeks</span>
        </div>
      </div>
      <div><div style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", borderRadius: 16, padding: 18 }}>
        <div className="row" style={{ justifyContent: "space-between" }}><b style={{ color: "#fff" }}>Sample decision</b><span className="tag amb">SIMULATED</span></div>
        {[["SGLang", "PASS", "#2563eb", "$0.012 / 1k good answers"], ["vLLM", "FAIL", "#0f9488", "7.6% timeouts in bursts"], ["Ollama", "FAIL", "#d97706", "not built for peak load"]].map((r) => (
          <div key={r[0]} className="row" style={{ justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <span style={{ color: "#fff" }}><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: r[2], marginRight: 8 }} />{r[0]}</span>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>{r[3]}</span><span className={`tag ${r[1] === "PASS" ? "grn" : "red"}`}>{r[1]}</span>
          </div>))}
        <div style={{ marginTop: 12, fontSize: 12.5, color: "#cbd5e1" }}>Recommendation: adopt <b style={{ color: "#5eead4" }}>SGLang</b> - passes all gates at the lowest cost per good answer.</div>
      </div></div></div></div>

      <div className="lsec" id="purpose"><div className="grid g2" style={{ alignItems: "center", gap: 40 }}>
        <div><div className="tag">PURPOSE OF THE APPLICATION</div><h2 style={{ marginTop: 8 }}>Why PRAVIA exists</h2>
          <p style={{ fontSize: 14, color: "var(--ink2)", margin: "0 0 10px" }}><Acr light /></p>
          <p style={{ fontSize: 16.5, color: "var(--ink2)" }}>{D.purposeSimple.replace(/OpenVals/g, "PRAVIA")}</p>
          <div className="grid g2 mt"><div className="callout blue"><b>Running AI</b> (engines like vLLM or SGLang) makes it fast and cheap.</div><div className="callout"><b>Proving AI</b> (PRAVIA) shows it is correct, resilient and worth it.</div></div>
        </div>
        <div className="card"><h3>The problem in one picture</h3>{D.problems.slice(0, 4).map((p: string[]) => (
          <div key={p[0]} style={{ padding: "9px 0", borderBottom: "1px solid var(--line)" }}><b style={{ fontSize: 13 }}>{p[0]}</b><div className="muted" style={{ fontSize: 12.5 }}>Fix: {p[2]}</div></div>))}</div>
      </div></div>

      <div className="band"><div className="lsec" id="vision"><div className="tag">VISION</div><h2 style={{ marginTop: 8 }}>Make every enterprise AI decision provable.</h2><p className="lead">{D.vision}</p>
        <div className="grid g4">{D.sourceIdeas.map((x: any) => <div key={x.title} className="card"><div style={{ fontSize: 22 }}><H s={x.icon} /></div><h3>{x.title}</h3><p style={{ fontSize: 13 }}>{x.text}</p></div>)}</div></div></div>

      <div className="lsec" id="objectives"><div className="tag">OBJECTIVES</div><h2 style={{ marginTop: 8 }}>What we will achieve, and how we will know</h2><p className="lead">Seven objectives, each with a simple measure of success.</p>
        <div className="grid g4">{D.objectives.map((o: any, i: number) => <div key={o.id} className="card" style={{ borderTop: `4px solid ${COLORS[i % 7]}` }}><div className="pill-num">{o.id}</div><h3 style={{ marginTop: 4 }}>{o.text}</h3><p className="muted" style={{ fontSize: 12.5 }}><b>We will know when:</b> {o.measure}</p></div>)}</div></div>

      <div className="band"><div className="lsec" id="reqs"><div className="tag">REQUIREMENTS</div><h2 style={{ marginTop: 8 }}>What the platform must do - in plain terms</h2>
        <p className="lead">{D.fr.length} functional and {D.nfr.length} non-functional requirements sit behind these. The full, traceable list is inside the application.</p>
        <div className="grid g3">{D.homeRequirements.functional.map((r: any) => <div key={r.t} className="card"><div style={{ fontSize: 22 }}><H s={r.icon} /></div><h3>{r.t}</h3><p style={{ fontSize: 13 }}>{r.d}</p></div>)}</div>
        <h3 style={{ margin: "26px 0 10px" }}>How well it must do it</h3>
        <div className="grid g3">{D.homeRequirements.quality.map((r: any) => <div key={r.t} className="row" style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px", alignItems: "flex-start", flexWrap: "nowrap" }}><span style={{ color: "var(--teal)", fontSize: 16 }}>✓</span><div><b style={{ fontSize: 13 }}>{r.t}</b><div className="muted" style={{ fontSize: 12.5 }}>{r.d}</div></div></div>)}</div>
      </div></div>

      <div className="lsec" id="arch"><div className="tag">SOLUTION ARCHITECTURE</div><h2 style={{ marginTop: 8 }}>How a request flows through PRAVIA</h2>
        <p className="lead">Each tenant's evaluation enters through its own isolated workspace, is planned by the control plane, executed by agents against any engine, and returned as signed evidence. Watch the flow, or click a step.</p>
        <ArchDiagram /></div>

      <div className="band"><div className="lsec" id="roadmapL"><div className="tag">ROADMAP</div><h2 style={{ marginTop: 8 }}>From first lab to ecosystem in 30 weeks</h2><p className="lead">A lean team of 3 to 4 people and 1 to 2 GPUs reaches the first usable release in about 10 weeks.</p>
        <div className="tl">{D.phases.map((p: any) => <div key={p.id} className="ti"><div className="tdot" style={{ borderColor: p.color }} /><div className="pill-num">WEEKS {p.weeks}</div><h3 style={{ margin: "2px 0 6px", fontSize: 14.5 }}>{p.name.replace(/Phase \d - /, "")}</h3>{p.release !== "-" ? <span className="tag" style={{ background: p.color + "22", color: p.color }}>{p.release}</span> : <span className="tag gry">Foundations</span>}<p style={{ fontSize: 12.5, color: "var(--ink2)", marginTop: 6 }}>{p.deliverables}</p></div>)}</div></div></div>

      <div className="lsec" id="benefits"><div className="tag">END-USER BENEFITS</div><h2 style={{ marginTop: 8 }}>What each user gets, in business terms</h2><p className="lead">Different people in the organisation get different value from the same evidence.</p>
        <div className="grid g3">{D.benefits.map((b: any) => <div key={b.who} className="card"><div className="row" style={{ justifyContent: "space-between" }}><span style={{ fontSize: 24 }}><H s={b.icon} /></span><span className="tag gry">{b.who}</span></div><h3 className="mt" style={{ marginTop: 8 }}>{b.head}</h3><p style={{ fontSize: 13 }}>{b.text}</p><div className="callout mt" style={{ padding: "8px 10px", fontSize: 12.5 }}><b>Result:</b> {b.gain}</div></div>)}</div></div>

      <div className="band"><div className="lsec" id="tenancy"><div className="tag">MULTI-TENANT PLATFORM</div><h2 style={{ marginTop: 8 }}>One platform, many organisations</h2><p className="lead">The provider runs PRAVIA; each customer organisation (tenant) gets its own isolated workspace.</p>
        <div className="grid g2">
          <div className="card" style={{ borderTop: "4px solid #d97706" }}><h3>🏢 Provider</h3><ul className="clean"><li>Onboards tenants, sets plans and quotas</li><li>Monitors platform health, usage and billing</li><li>Opens a tenant workspace only in audited support view</li><li>Never mixes data between tenants</li></ul></div>
          <div className="card" style={{ borderTop: "4px solid #0f9488" }}><h3>👥 Tenant</h3><ul className="clean"><li>Own users, roles and single sign-on</li><li>Own targets, suites, runs and evidence vault</li><li>Chooses region and isolation level</li><li>Runs the six-step assurance journey</li></ul></div>
        </div>
        <div className="grid g3 mt">{D.isolationModels.map((m: any) => <div key={m.name} className="card"><h3>{m.name}</h3><p style={{ fontSize: 13 }}>{m.d}</p></div>)}</div>
        <div style={{ textAlign: "center", marginTop: 36 }}><button className="btn pri bigbtn" onClick={start}>▶&nbsp; Start Journey</button><p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Sign in as the provider or as a tenant. Demo accounts are on the sign-in page.</p></div>
      </div></div>
      <div style={{ background: "#0b1428", color: "#94a3b8", textAlign: "center", padding: 18, fontSize: 12 }}>PRAVIA · Performance, Reliability &amp; Assurance Validation for Inference &amp; Agents · Evidence-grade assurance for every AI engine and agent</div>
    </div>
  );
}
