// Compact, executive PRAVIA Home Page with 3 app-wide themes and bespoke SVG section symbols.
import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import CertArch from "../../components/CertArch";
import { StatusBadge } from "../../components/Scorecard";
import ThemeSwitcher from "../../components/ThemeSwitcher";
import { D } from "../../lib/catalog";
import { JURISDICTIONS, MIN_REGULATORY_WEIGHT, SECTORS } from "../../lib/regulations";
import { PRAVIA_THEMES, useTheme } from "../../lib/theme";
import { CATS, GROUP_COLOR, GROUP_ORDER, GROUP_Q, GROUPS, STATUS, TC, TYPES } from "../../lib/targets";
import { useSession } from "../../lib/useSession";

const scroll = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

const NAV = [
  ["standard", "Standard"],
  ["regulations", "Regulations"],
  ["coverage", "Coverage"],
  ["journey", "Journey"],
  ["remediation", "Audit & Fixes"],
  ["governance", "Platform & Stack"],
];

/* Bespoke inline SVG symbols for every section header */
const IconShieldCheck = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const IconGlobeScale = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z" />
  </svg>
);

const IconGridLayers = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </svg>
);

const IconPipeline = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="5" cy="12" r="2.5" />
    <circle cx="12" cy="6" r="2.5" />
    <circle cx="12" cy="18" r="2.5" />
    <circle cx="19" cy="12" r="2.5" />
    <path d="M7.3 10.6 9.8 7.8M7.3 13.4l2.5 2.8M14.2 7.8l2.5 2.8M14.2 16.2l2.5-2.8" />
  </svg>
);

const IconAuditSpark = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11l3 3L22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
);

const IconArchitecture = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 12 12 17 22 12" />
    <polyline points="2 17 12 22 22 17" />
  </svg>
);

const IconLaunch = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
    <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
    <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
    <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
  </svg>
);

function SecHeader({ icon, eyebrow, title }: { icon: ReactNode; eyebrow: string; title: string }) {
  return (
    <div className="sec-head">
      <div className="sec-icon" aria-hidden="true">{icon}</div>
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
      </div>
    </div>
  );
}

const PREVIEW_RUNS = [
  {
    name: "PRISM Clinical Assistant",
    type: "A1 Conversational AI",
    jurisdiction: "India · 79% reg wt",
    score: 92.4,
    status: "WARN",
    note: "1 P1 · 1 P2 · +4.2 pts uplift",
  },
  {
    name: "Solace Agent Mesh",
    type: "A4 Multi-Agent System",
    jurisdiction: "EU AI Act · 76% reg wt",
    score: 91.9,
    status: "FAIL",
    note: "1 P0 Regulatory · Tool guardrail gate",
  },
  {
    name: "Forge Finance Mesh",
    type: "A4 Multi-Agent System",
    jurisdiction: "India DPDP · 79.1% reg wt",
    score: 26.2,
    status: "FAIL",
    note: "3 P0 · 4 P1 · +44.1 pts projected uplift",
  },
];

const PLATFORM_PILLARS = [
  ["Smart Target Onboarding", "Localhost & production endpoints, optional auth/API keys, LLM description synthesis, and mandatory-gated dynamic PRAVIA Evaluation Card generation (2–10 cards)."],
  ["Live Probing & Privacy Guard", "Pooled async HTTP probing with real-time progress streaming, synthetic PII masking, and opt-in Docker DB aggregate snapshot fallback during LLM key outages."],
  ["Dynamic Comparison & Sync", "Compare 2–4 targets side-by-side across weighted regulatory cards and union parameter matrices with one-click Refresh across Dashboard, Catalog, and Compare."],
  ["Post-Evaluation Remediation", "Every iteration produces prioritized P0/P1/P2 audit recommendations, projected score uplift, iteration-over-iteration deltas, and downloadable Markdown plans."],
];

const STACK_PILLS = [
  "React 18 + TypeScript",
  "FastAPI + Uvicorn ASGI",
  "SQLAlchemy 2.0 + SQLite",
  "httpx Async Probe Engine",
  "PyJWT Multi-Tenant RBAC",
  "SHA-256 Evidence Sealing",
  "9 Regulatory Jurisdictions",
  "18 Specialist Agents",
];

export default function Landing() {
  const nav = useNavigate();
  const s = useSession();
  const [activeTheme, setTheme, themeMeta] = useTheme();
  const enter = () => nav(s ? "/app" : "/login");

  return (
    <div className="landing-root">
      {/* Compact Sticky Top Navigation with App-Wide 3-Theme Switcher */}
      <div className="lnav">
        <div className="brand" style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="logo" aria-hidden="true"><IconShieldCheck /></div>
          <div>
            <b>PRAVIA</b>
            <span>AI Test, Regulatory Compliance &amp; Certification</span>
          </div>
        </div>
        <div className="row" style={{ marginLeft: "auto", gap: 14 }}>
          {NAV.map(([id, l]) => (
            <span key={id} className="lk" onClick={() => scroll(id)}>{l}</span>
          ))}
          <ThemeSwitcher variant="dark" compact />
          <button className="btn pri sm" onClick={enter}>
            {s ? "Open Workspace →" : "▶ Start Journey"}
          </button>
        </div>
      </div>

      {/* Compact Executive Hero */}
      <div className="lhero">
        <div className="in">
          <div>
            <div style={{ fontSize: 12, letterSpacing: ".05em", color: "#cbd5e1", fontWeight: 600 }}>
              <span className="acr">
                <b>P</b>erformance, <b>R</b>eliability &amp; <b>A</b>ssurance <b>V</b>alidation for <b>I</b>nference &amp; <b>A</b>gents
              </span>
            </div>
            <h1>Independent AI testing, global regulatory compliance &amp; certification.</h1>
            <p>
              One umbrella audit engine for every AI system you build or buy — generating dynamic country-specific evaluation cards, enforcing ≥ {MIN_REGULATORY_WEIGHT}% regulatory weightage, sealing tamper-evident scorecards, and guiding remediation to market readiness.
            </p>
            <div className="row" style={{ marginTop: 18, gap: 10 }}>
              <button className="btn pri bigbtn" onClick={enter}>
                {s ? "Open Workspace →" : "▶ Start Journey"}
              </button>
              <button
                className="btn bigbtn"
                style={{ background: "rgba(255,255,255,.08)", color: "#fff", borderColor: "rgba(255,255,255,.22)" }}
                onClick={() => scroll("regulations")}
              >
                Global Regulatory Engine
              </button>
              <button
                className="btn bigbtn"
                style={{ background: "rgba(255,255,255,.05)", color: "#cbd5e1", borderColor: "rgba(255,255,255,.16)" }}
                onClick={() => scroll("journey")}
              >
                How It Works
              </button>
            </div>
            <div className="row" style={{ marginTop: 18, gap: 18, color: "#94a3b8", fontSize: 12 }}>
              {[
                [CATS.length, "categories"],
                [TYPES.length, "target types"],
                [JURISDICTIONS.length, "jurisdictions"],
                [`≥${MIN_REGULATORY_WEIGHT}%`, "reg floor"],
                [D.agents.length, "agents"],
                ["P0–P2", "audit engine"],
              ].map(([n, l]) => (
                <span key={l}>
                  <b style={{ color: "#fff", fontSize: 15.5 }}>{n}</b> {l}
                </span>
              ))}
            </div>
          </div>

          {/* Compact Live Scorecard + Theme Preview Card */}
          <div style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.14)", borderRadius: 14, padding: 14 }}>
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
              <b style={{ color: "#fff", fontSize: 13.5 }}>Live Certification &amp; Audit Snapshot</b>
              <span className="tag" style={{ background: "rgba(255,255,255,.12)", color: "#fff" }}>
                {themeMeta.name}
              </span>
            </div>
            {PREVIEW_RUNS.map((c) => (
              <div
                key={c.name}
                className="row"
                style={{ justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,.08)", flexWrap: "nowrap" }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: "#fff", fontSize: 12.8, fontWeight: 600 }}>{c.name}</div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>{c.type} · {c.jurisdiction}</div>
                  <div style={{ fontSize: 10.8, color: "#cbd5e1", marginTop: 1 }}>{c.note}</div>
                </div>
                <span style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
                  <b style={{ color: "#fff", fontSize: 16 }}>{c.score}</b>
                  <span className="tag" style={{ background: STATUS[c.status].color, color: "#fff", margin: 0 }}>
                    {c.status}
                  </span>
                </span>
              </div>
            ))}
            <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,.08)" }}>
              <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 5 }}>
                Application Journey Theme (applies across Home, Login &amp; Workspace):
              </div>
              <div className="row" style={{ gap: 6 }}>
                {PRAVIA_THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setTheme(th.id)}
                    style={{
                      flex: 1,
                      border: `1px solid ${activeTheme === th.id ? "#fff" : "rgba(255,255,255,.18)"}`,
                      background: activeTheme === th.id ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.05)",
                      color: "#fff",
                      borderRadius: 8,
                      padding: "6px 7px",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <div className="row" style={{ gap: 5, flexWrap: "nowrap" }}>
                      <span className="theme-dot" style={{ background: `linear-gradient(135deg, ${th.accent} 55%, ${th.chrome} 55%)` }} />
                      <span>{th.short}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: Independent Standard & Platform Capabilities */}
      <div className="lsec" id="standard">
        <SecHeader
          icon={<IconShieldCheck />}
          eyebrow="INDEPENDENT AUDIT STANDARD"
          title="Why PRAVIA exists — one independent umbrella for every AI application"
        />
        <p className="lead">
          PRAVIA is decoupled from external AI apps: it evaluates chatbots, RAG assistants, multi-agent meshes, ML models, and infrastructure against global &amp; regional standards, surfaces every compliance miss, and gives tenants an actionable roadmap to go to market.
        </p>
        <div className="grid g4">
          {PLATFORM_PILLARS.map(([title, desc]) => (
            <div key={title} className="card" style={{ borderTop: "3px solid var(--teal)" }}>
              <h3>{title}</h3>
              <p style={{ fontSize: 12.5 }}>{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Global & Country-Specific Regulatory Engine */}
      <div className="band">
        <div className="lsec" id="regulations">
          <SecHeader
            icon={<IconGlobeScale />}
            eyebrow="GLOBAL & COUNTRY-SPECIFIC COMPLIANCE"
            title={`${JURISDICTIONS.length} regulatory jurisdictions, ${SECTORS.length} sectors, ≥ ${MIN_REGULATORY_WEIGHT}% regulatory weight floor`}
          />
          <p className="lead">
            Every target generates application-prefixed evaluation cards tailored to its deployment country and industry sector. Regulatory cards always carry at least <b>{MIN_REGULATORY_WEIGHT}%</b> of total weight (with <b>3×</b> regulatory critical, <b>2×</b> regulatory standard, and <b>1×</b> operational weights).
          </p>
          <div className="grid g3">
            {JURISDICTIONS.map((j) => (
              <div key={j.id} className="card" style={{ padding: "11px 13px", borderLeft: "4px solid var(--teal)" }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <b style={{ fontSize: 13.5 }}>{j.name}</b>
                  <span className="tag p1" style={{ margin: 0 }}>{j.id}</span>
                </div>
                <div className="muted" style={{ fontSize: 11.8, marginTop: 4 }}>
                  {j.frameworks.join(" · ")}
                </div>
              </div>
            ))}
          </div>
          <div className="row mt" style={{ gap: 6 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>Industry overlays:</span>
            {SECTORS.map((sec) => (
              <span key={sec.id} className="tag gry">{sec.name}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Section 3: 5 Categories, 27 Target Types & Dynamic Evaluation Cards */}
      <div className="lsec" id="coverage">
        <SecHeader
          icon={<IconGridLayers />}
          eyebrow="COMPLETE AI COVERAGE"
          title={`${CATS.length} categories, ${TYPES.length} target types & dynamic evaluation cards`}
        />
        <p className="lead">
          Every AI system maps to exactly one target type with dynamic evaluation cards and parameters across four groups ({GROUP_ORDER.map((g) => GROUPS[g]).join(", ")}).
        </p>
        <div className="grid g5">
          {CATS.map((c: any) => {
            const catTypes = TYPES.filter((x: any) => x.cat === c.id);
            return (
              <div key={c.id} className="card" style={{ borderTop: `4px solid ${c.color}`, padding: "12px 13px" }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="pill-num">CATEGORY {c.id}</span>
                  <span className="tag gry" style={{ margin: 0 }}>{catTypes.length} types</span>
                </div>
                <h3 style={{ margin: "4px 0" }}>{c.name}</h3>
                <p style={{ fontSize: 12, marginBottom: 8 }}>{c.definition}</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                  {catTypes.map((x: any) => (
                    <span
                      key={x.id}
                      className="tag gry"
                      style={{ fontSize: 10.5, padding: "1px 6px", margin: 0 }}
                      title={x.name}
                    >
                      <b style={{ color: c.color }}>{x.id}</b> {x.name}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid g4 mt">
          {TC.modes.map((m: any) => (
            <div key={m.id} className="callout" style={{ padding: "9px 12px", fontSize: 12.5 }}>
              <b>{m.name}</b> · {m.desc}
            </div>
          ))}
        </div>
      </div>

      {/* Section 4: End-to-End Certification Journey */}
      <div className="band">
        <div className="lsec" id="journey">
          <SecHeader
            icon={<IconPipeline />}
            eyebrow="END-TO-END WORKFLOW"
            title={`From target registration to signed certificate — ${D.agents.length} specialist agents`}
          />
          <p className="lead">
            Register local or production targets with LLM description synthesis, generate dynamic regulatory cards, stream live probe progress, and seal tamper-evident SHA-256 scorecards.
          </p>
          <CertArch />
        </div>
      </div>

      {/* Section 5: Weighted Scorecards & Post-Evaluation Audit Recommendations */}
      <div className="lsec" id="remediation">
        <SecHeader
          icon={<IconAuditSpark />}
          eyebrow="SCORING, GATES & POST-EVALUATION REMEDIATION"
          title="Strict pass/fail gates paired with an actionable remediation roadmap"
        />
        <p className="lead">
          Each parameter scores 0 (worst), <b>75 (pass rule)</b>, to 100 (ideal). Breaking any critical or regulatory critical rule forces <b>FAIL</b> regardless of numeric score — and immediately generates prioritized fixes for the next iteration.
        </p>
        <div className="grid g2">
          <div className="card">
            <h3>Weighted Groups &amp; Policy Gates</h3>
            <div className="grid g2 mt" style={{ gap: 8 }}>
              {GROUP_ORDER.map((g) => (
                <div key={g} style={{ padding: "8px 10px", borderRadius: 8, background: "var(--card2)", border: "1px solid var(--line)", borderLeft: `3px solid ${GROUP_COLOR[g]}` }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <b style={{ fontSize: 12.5 }}>{GROUPS[g]}</b>
                    <b style={{ color: GROUP_COLOR[g], fontSize: 13 }}>{TC.group_weights[g]}%</b>
                  </div>
                  <div className="muted" style={{ fontSize: 11.2, marginTop: 2 }}>{GROUP_Q[g]}</div>
                </div>
              ))}
            </div>
            <div className="row mt" style={{ gap: 6 }}>
              <StatusBadge s="PASS" small />
              <StatusBadge s="WARN" small />
              <StatusBadge s="FAIL" small />
              <StatusBadge s="INCOMPLETE" small />
              <span className="muted" style={{ fontSize: 11.5 }}>Critical/regulatory failure always blocks PASS</span>
            </div>
          </div>

          <div className="card" style={{ borderLeft: "4px solid var(--teal)" }}>
            <h3>Post-Evaluation Audit Recommendation Engine</h3>
            <p style={{ fontSize: 12.6, marginBottom: 10 }}>
              Generated automatically for every iteration on <b>Scorecards &amp; Evidence</b>, <b>Workspace Dashboard</b>, and <b>Compare Targets</b>:
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                <span className="tag red" style={{ margin: 0 }}>P0 Regulatory</span>
                <span style={{ fontSize: 12.3, color: "var(--ink2)" }}>Mandatory compliance &amp; safety blockers with jurisdiction-specific legal references.</span>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                <span className="tag amb" style={{ margin: 0 }}>P1 Critical</span>
                <span style={{ fontSize: 12.3, color: "var(--ink2)" }}>Core reliability, hallucination, or operational accuracy failures blocking go-live.</span>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                <span className="tag p2" style={{ margin: 0 }}>P2 Standard</span>
                <span style={{ fontSize: 12.3, color: "var(--ink2)" }}>Optimization improvements, coverage gaps, projected score uplift &amp; Markdown export.</span>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                <span className="tag grn" style={{ margin: 0 }}>Iteration Delta</span>
                <span style={{ fontSize: 12.3, color: "var(--ink2)" }}>Tracks resolved vs persistent gaps across every re-test iteration toward Market Ready.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 6: Multi-Tenant Governance, Plans & Tech Stack */}
      <div className="band">
        <div className="lsec" id="governance">
          <SecHeader
            icon={<IconArchitecture />}
            eyebrow="MULTI-TENANT PLATFORM & TECH STACK"
            title="Isolated workspaces, transparent plans & modern architecture"
          />
          <p className="lead">
            Full tenant separation between organisations, audited provider oversight, and a modular Python + React architecture ready for enterprise scale.
          </p>
          <div className="grid g2">
            <div className="card" style={{ borderTop: "3px solid var(--amber)" }}>
              <h3>Provider Console</h3>
              <p style={{ fontSize: 12.5 }}>Onboards tenants, manages plans &amp; isolation models, monitors platform health, billing, and immutable audit logs, with audited support-view access.</p>
            </div>
            <div className="card" style={{ borderTop: "3px solid var(--teal)" }}>
              <h3>Tenant Workspace</h3>
              <p style={{ fontSize: 12.5 }}>Private workspace to register targets, tune regulatory card weights (≥ {MIN_REGULATORY_WEIGHT}%), run live/regression/compare evaluations, manage evidence, and export remediation plans.</p>
            </div>
          </div>

          <div className="grid g4 mt">
            {[
              { id: "Free (Sandbox)", price: "$0 / mo", limits: "2 targets · 15 credits/mo · 2 users", features: "Global Baseline, core A1/A2/B/C, 2-target compare, readiness summary" },
              { id: "Starter (Lab)", price: "$299 / mo", limits: "5 targets · 100 credits/mo · 5 users", features: "All A–E core types incl. A3/A4 agents, +1 country regulation, full P0–P2 roadmap & .md export" },
              { id: "Pro (Scale)", price: "$1,499 / mo", limits: "35 targets · 600 credits/mo · 25 users", features: "All 27 types + 2 add-ons, up to 3 country jurisdictions, CI/CD & scheduled monitor" },
              { id: "Enterprise (Global)", price: "$6,500+ / mo", limits: "200+ targets · 2,500+ credits/mo · 500 users", features: "All 9 jurisdictions & 5 sectors, SSO, dedicated/air-gapped isolation, Net-30 PO" },
            ].map((p) => (
              <div key={p.id} className="card" style={{ padding: "12px 14px" }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                  <h3 style={{ margin: 0 }}>{p.id}</h3>
                  <b style={{ color: "var(--teal)", fontSize: 13.5 }}>{p.price}</b>
                </div>
                <div style={{ fontSize: 11.8, fontWeight: 600, margin: "4px 0" }}>
                  {p.limits}
                </div>
                <div className="muted" style={{ fontSize: 11.6 }}>{p.features}</div>
              </div>
            ))}
          </div>

          <div className="card mt" style={{ padding: "11px 14px" }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <b style={{ fontSize: 12.8 }}>Power by Tools &amp; Tech Stacks</b>
              <div className="row" style={{ gap: 5 }}>
                {STACK_PILLS.map((pill) => (
                  <span key={pill} className="tag p1" style={{ margin: 0 }}>{pill}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Bottom CTA */}
      <div className="lhero" style={{ padding: "28px 28px" }}>
        <div className="in" style={{ gridTemplateColumns: "1fr", textAlign: "center", gap: 0 }}>
          <div>
            <div className="row" style={{ justifyContent: "center", gap: 8, marginBottom: 6 }}>
              <span style={{ display: "inline-grid", placeItems: "center", width: 30, height: 30, borderRadius: 8, background: "rgba(255,255,255,.14)", color: "#fff" }}>
                <IconLaunch />
              </span>
              <h2 style={{ color: "#fff", margin: 0, fontSize: 22 }}>Ready to certify your AI system?</h2>
            </div>
            <p style={{ color: "#cbd5e1", margin: "0 auto 14px", fontSize: 13.8 }}>
              Your chosen theme (<b>{themeMeta.name}</b>) carries automatically across the entire PRAVIA journey. Demo password: <b>demo</b>.
            </p>
            <button className="btn pri bigbtn" onClick={enter}>
              {s ? "Open Workspace →" : "▶ Start Journey"}
            </button>
          </div>
        </div>
      </div>

      <div style={{ textAlign: "center", padding: "12px 18px", color: "var(--muted)", fontSize: 11.8, background: "var(--bg)", borderTop: "1px solid var(--line)" }}>
        PRAVIA · {D.meta.full} · Theme: {themeMeta.name}
      </div>
    </div>
  );
}
