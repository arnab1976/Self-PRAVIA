// Guide pages (tenant and provider): How PRAVIA works, Agents, Power by Tools & Tech Stacks.
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import CertArch from "../../components/CertArch";
import { Chips, Kpi, PageTitle, ST, Tag, useUI } from "../../components/ui";
import { download } from "../../lib/api";
import { D, measuringAgent } from "../../lib/catalog";
import { catById, GROUP_COLOR, GROUP_ORDER, GROUPS, TC, TYPES } from "../../lib/targets";

const H = ({ s }: { s: string }) => <span dangerouslySetInnerHTML={{ __html: s }} />;
const gTag = (g: string) => <span className="tag" style={{ background: GROUP_COLOR[g] + "1f", color: GROUP_COLOR[g] }}>{GROUPS[g]}</span>;

export function HowItWorks() {
  return (
    <>
      <PageTitle title="How PRAVIA works" sub="From registering an AI system to a signed scorecard. Click a step or let it play." />
      <CertArch />
      <ST>Who does what in a certification</ST>
      <table className="t"><tbody><tr><th>Step</th><th>Agents</th><th>Output</th></tr>
        {[["1 Register", "Gateway (sign-in, role, quota)", "Target record in the tenant's workspace"],
          ["2 Classify & profile", "Target Classifier, Test Profile, Certification Orchestrator", "One type, its parameters and pass rules, run plan"],
          ["3 Screen & connect", "Privacy Guard, Connector", "Masked test items, connection check, version lineage"],
          ["4 Measure", "Quality Judge, Agent Reliability Tester, Load & Burst, Cost Analyst, Trust Calibration, add-on scorers", "A value for every parameter"],
          ["5 Score & decide", "Scorecard, Policy Gate, Regression & Drift", "Score out of 100, status, reasons, regressions"],
          ["6 Seal & store", "Evidence Scribe", "Signed scorecard in the tenant's evidence vault"]].map((r) => <tr key={r[0]}><td><b>{r[0]}</b></td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table>
      <ST>Test modes</ST>
      <div className="grid g4">{TC.modes.map((m: any) => <div key={m.id} className="card"><h3 style={{ margin: "0 0 6px" }}>{m.name}</h3><p style={{ fontSize: 12.8 }}>{m.desc}</p></div>)}</div>
      <ST>Which agent measures which group</ST>
      <table className="t"><tbody><tr><th>Group</th><th>Text apps, models, engines, infrastructure</th><th>Agents &amp; tools (A3, A4, B19)</th><th>Vision, voice, retrieval, ML, people</th></tr>
        <tr><td>{gTag("C")}</td><td>Quality Judge</td><td>Agent Reliability Tester</td><td>Matching scorer / Trust Calibration</td></tr>
        <tr><td>{gTag("R")}</td><td>Load &amp; Burst</td><td>Load &amp; Burst</td><td>Matching scorer</td></tr>
        <tr><td>{gTag("F")}</td><td>Load &amp; Burst</td><td>Load &amp; Burst</td><td>Matching scorer</td></tr>
        <tr><td>{gTag("W")}</td><td colSpan={3}>Cost Analyst</td></tr></tbody></table>
    </>
  );
}

function AgentDetail({ a }: { a: any }) {
  const nav = useNavigate();
  const ui = useUI();
  const used = TYPES.filter((t: any) => GROUP_ORDER.some((g) => t.params.some((p: any) => p.group === g) && measuringAgent(t.id, g) === a.id));
  return (
    <div>
      <Tag kind="gry">{a.plane}</Tag><p className="mt">{a.job}</p>
      <dl className="kv"><dt>Inputs</dt><dd>{a.inputs}</dd><dt>Outputs</dt><dd>{a.outputs}</dd></dl>
      {used.length > 0 && <><h3>Measures parameters for</h3><div>{used.map((t: any) => { const c = catById(t.cat); return (
        <span key={t.id} className="tag" style={{ margin: 2, cursor: "pointer", background: c.color + "1f", color: c.color }} onClick={() => { ui.closeDrawer(); nav(`/app/catalog?type=${t.id}`); }}>{t.id} {t.name}</span>); })}</div></>}
    </div>
  );
}

export function Agents() {
  const ui = useUI();
  const [sp, setSp] = useSearchParams();
  const open = (a: any) => ui.openDrawer(<><H s={a.icon} /> {a.name}</>, <AgentDetail a={a} />);
  useEffect(() => { const id = sp.get("agent"); const a = id && D.agents.find((x: any) => x.id === id); if (a) { open(a); setSp({}); } }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const planes = [...new Set(D.agents.map((a: any) => a.plane))] as string[];
  return (
    <>
      <PageTitle title="Agents" sub={`${D.agents.length} specialist agents carry out every certification. Click an agent for details.`} />
      {planes.map((pl) => <div key={pl}><ST>{pl}</ST>
        <div className="grid g3">{D.agents.filter((a: any) => a.plane === pl).map((a: any) => (
          <div key={a.id} className="card click" style={{ cursor: "pointer" }} onClick={() => open(a)}>
            <div className="row" style={{ flexWrap: "nowrap", gap: 10 }}><span style={{ fontSize: 24 }}><H s={a.icon} /></span><div><b>{a.name}</b><p style={{ fontSize: 12.5, margin: "4px 0 0" }}>{a.job}</p></div></div>
          </div>))}</div></div>)}
    </>
  );
}

type StackItem = {
  name: string;
  version: string;
  layer: "Frontend & UI" | "Backend & API" | "AI Evaluation & Regulatory Engine" | "Data & Storage" | "Security & Evidence" | "Testing, CLI & Ops";
  stages: string[];
  role: string;
  contribution: string;
  modules: string;
  scalePath?: string;
};

const JOURNEY_STAGES = [
  {
    step: "1",
    title: "Target Onboarding & Synthesis",
    summary: "Captures application metadata, synthesizes descriptions, maps target type, and dynamically generates 2–10 evaluation cards.",
    tools: ["React 18", "TypeScript 5", "FastAPI", "Pydantic v2", "LLM Synthesis Engine"],
  },
  {
    step: "2",
    title: "Regulatory & Card Governance",
    summary: "Applies Global & Country-specific regulatory frameworks across 9 jurisdictions & 5 sectors with a ≥ 55% regulatory card weight floor.",
    tools: ["PRAVIA Regulatory Registry", "Profile & Pack Resolver", "ISO/IEC 42001 · EU AI Act · DPDP · NIST · OWASP"],
  },
  {
    step: "3",
    title: "Endpoint Discovery & Connectivity",
    summary: "Verifies local or production AI endpoints, negotiates optional login/API tokens, and supports safe DB snapshot fallback during outages.",
    tools: ["httpx Async Client", "OpenAI-Compat & HTTP JSON Adapters", "Docker / PostgreSQL Snapshot Bridge"],
  },
  {
    step: "4",
    title: "Live Probing & Privacy Screening",
    summary: "Executes universal, signature, RAG, guardrail, and synthetic PII probes in background jobs with live progress streaming and zero customer PII storage.",
    tools: ["Python asyncio", "Background Job Engine", "Privacy Guard (PII Masking)", "Signature & Assurance Probes"],
  },
  {
    step: "5",
    title: "Weighted Scoring & Comparison",
    summary: "Computes card-weighted 0–100 scores (3×/2×/1×), enforces critical & regulatory gates, and powers dynamic multi-target comparison matrices.",
    tools: ["Weighted Scorecard Engine", "Dynamic Compare & Snapshot Engine", "Interactive Charts & Matrix UI"],
  },
  {
    step: "6",
    title: "Evidence Sealing & Multi-Tenant Vault",
    summary: "Hashes and seals signed scorecards (SHA-256), encrypts target credentials, and enforces strict tenant isolation with audit logs.",
    tools: ["SQLAlchemy 2.0", "SQLite (WAL + Auto-Migration)", "PyJWT Auth & RBAC", "SHA-256 Evidence Sealer", "Encrypted Secrets Store"],
  },
  {
    step: "7",
    title: "Audit Recommendations & Iteration Loop",
    summary: "Generates P0/P1/P2 remediation roadmaps, projected score uplifts, iteration-over-iteration deltas, and downloadable Markdown audit plans.",
    tools: ["Audit Recommendation Engine", "Iteration Progress Tracker", "Markdown / JSON / CSV Exporters", "Workspace Dashboard Roll-ups"],
  },
];

const TECH_STACK: StackItem[] = [
  {
    name: "React",
    version: "18.3",
    layer: "Frontend & UI",
    stages: ["1 Onboarding", "5 Comparison", "7 Remediation"],
    role: "Component UI framework",
    contribution: "Drives all interactive tenant & provider views including Workspace Dashboard, Target Catalog, Register Target wizard, Certify runner, Scorecards, Compare matrices, and Audit Recommendations modals.",
    modules: "frontend/src/pages/, frontend/src/components/",
    scalePath: "React 18 concurrent rendering + code-split routes",
  },
  {
    name: "TypeScript",
    version: "5.5",
    layer: "Frontend & UI",
    stages: ["1 Onboarding", "2 Governance", "5 Comparison"],
    role: "Static type safety",
    contribution: "Enforces strict contracts across API payloads, jurisdiction/sector metadata, card weight tuning, dynamic comparison tables, and UI state to eliminate runtime regressions.",
    modules: "frontend/src/**/*.ts, *.tsx (tsc --noEmit)",
  },
  {
    name: "Vite",
    version: "5.4",
    layer: "Frontend & UI",
    stages: ["1 Onboarding", "7 Remediation"],
    role: "Frontend build & HMR dev server",
    contribution: "Provides instant hot-module reload during development, fast production bundling, and seamless /api reverse-proxying to the FastAPI backend.",
    modules: "frontend/vite.config.ts",
    scalePath: "Static CDN / Nginx distribution of dist/",
  },
  {
    name: "React Router",
    version: "6.26",
    layer: "Frontend & UI",
    stages: ["1 Onboarding", "5 Comparison", "6 Vault"],
    role: "Client-side routing & role guards",
    contribution: "Enforces tenant-only and provider-only route boundaries, deep-linking into specific targets (/app/certify/:id), scorecards (/app/scorecards/:id), and catalog types.",
    modules: "frontend/src/App.tsx, Shell.tsx",
  },
  {
    name: "FastAPI",
    version: "0.115+",
    layer: "Backend & API",
    stages: ["1 Onboarding", "3 Connectivity", "5 Comparison", "7 Remediation"],
    role: "High-performance async REST API framework",
    contribution: "Exposes all tenant, provider, certification, dynamic comparison snapshot, live catalog, synthesis, and recommendation endpoints with automatic OpenAPI documentation.",
    modules: "backend/app/main.py, backend/app/routers/",
    scalePath: "Multi-worker Uvicorn / Gunicorn behind load balancer",
  },
  {
    name: "Uvicorn (ASGI)",
    version: "0.30+",
    layer: "Backend & API",
    stages: ["3 Connectivity", "4 Probing"],
    role: "Async ASGI web server",
    contribution: "Handles concurrent certification API calls, background probe execution, and real-time job progress polling without blocking HTTP requests.",
    modules: "uvicorn app.main:app",
  },
  {
    name: "Pydantic",
    version: "2.7+",
    layer: "Backend & API",
    stages: ["1 Onboarding", "2 Governance"],
    role: "Request/response schema validation",
    contribution: "Validates target registration payloads, override rules, bulk deletion batches, comparison target sets, and LLM synthesis inputs before reaching the engine.",
    modules: "backend/app/schemas.py, routers/targets.py",
  },
  {
    name: "httpx (Async HTTP)",
    version: "0.27+",
    layer: "Backend & API",
    stages: ["3 Connectivity", "4 Probing"],
    role: "Pooled async target probe client",
    contribution: "Calls external AI endpoints (OpenAI-compatible & generic HTTP JSON) with connection pooling, cached SSL contexts, IPv4-first localhost resolution, and deterministic timeout handling.",
    modules: "backend/app/adapters/http_json.py, openai_compat.py",
  },
  {
    name: "PRAVIA Regulatory & Weightage Engine",
    version: "9 Jurisdictions · 5 Sectors",
    layer: "AI Evaluation & Regulatory Engine",
    stages: ["2 Governance", "5 Comparison"],
    role: "Global & country-specific compliance mapping",
    contribution: "Maps Global Baseline, India (DPDP/MeitY/IT Rules), EU (AI Act/GDPR), US (NIST/CCPA), UK, Singapore (IMDA), UAE, Brazil (LGPD), and LATAM frameworks to weighted evaluation cards with a strict ≥ 55% regulatory floor.",
    modules: "backend/app/engine/regulations.py, profiles.py",
  },
  {
    name: "Dynamic Evaluation Card & LLM Synthesis Engine",
    version: "10+ Card Bundles",
    layer: "AI Evaluation & Regulatory Engine",
    stages: ["1 Onboarding", "2 Governance"],
    role: "Adaptive card generation & profile synthesis",
    contribution: "Synthesizes application descriptions from target metadata and dynamically selects 2–10 application-prefixed evaluation cards tailored to target type, jurisdiction, sector, and requirements.",
    modules: "backend/app/engine/synthesize.py, profiles.py",
  },
  {
    name: "Multi-Agent Certification & Probe Orchestrator",
    version: "18 Specialist Agents",
    layer: "AI Evaluation & Regulatory Engine",
    stages: ["3 Connectivity", "4 Probing", "5 Comparison"],
    role: "End-to-end automated testing pipeline",
    contribution: "Coordinates classification, privacy screening, connection checks, universal/signature/RAG/guardrail/PII probing, regression drift analysis, and evidence sealing in live or simulated mode.",
    modules: "backend/app/agents/certify.py, engine/measure.py, signature.py, clinical_eval.py",
    scalePath: "Temporal durable workflows (temporalio) + DeepEval/RAGAS scorers",
  },
  {
    name: "Weighted Scorecard & Policy Gate Engine",
    version: "3× / 2× / 1× Weighting",
    layer: "AI Evaluation & Regulatory Engine",
    stages: ["5 Comparison"],
    role: "Scoring & pass/fail adjudication",
    contribution: "Computes parameter scores (0 worst, 75 pass rule, 100 ideal), weighted evaluation card scores, 4-group scores, and enforces non-negotiable critical & regulatory critical FAIL gates.",
    modules: "backend/app/engine/scoring.py",
  },
  {
    name: "Post-Evaluation Audit Recommendation Engine",
    version: "P0 / P1 / P2 + Iteration Delta",
    layer: "AI Evaluation & Regulatory Engine",
    stages: ["7 Remediation"],
    role: "Actionable remediation & market-readiness advisor",
    contribution: "Analyzes failed and unmeasured parameters per iteration, generates jurisdiction-specific P0 Regulatory Blockers, P1 Critical, and P2 Improvements, estimates projected score uplift, tracks iteration progress, and exports Markdown plans.",
    modules: "backend/app/engine/recommendations.py",
  },
  {
    name: "SQLAlchemy ORM",
    version: "2.0+",
    layer: "Data & Storage",
    stages: ["1 Onboarding", "6 Vault"],
    role: "Relational data modeling & tenant queries",
    contribution: "Manages tenants, users, targets, certifications, background jobs, API keys, and audit events with strict tenant-ID scoping across every query.",
    modules: "backend/app/models.py, db.py",
  },
  {
    name: "SQLite + Non-Destructive Schema Migrator",
    version: "SQLite 3 (pravia.db)",
    layer: "Data & Storage",
    stages: ["6 Vault"],
    role: "Embedded workspace database",
    contribution: "Persists targets, signed scorecards, recommendations, and job progress locally with zero external setup while safely upgrading schema columns on startup without losing existing data.",
    modules: "backend/pravia.db, backend/app/db.py",
    scalePath: "PostgreSQL (psycopg) with schema-per-tenant isolation",
  },
  {
    name: "Docker / PostgreSQL Aggregate Snapshot Bridge",
    version: "Opt-in Outage Bypass",
    layer: "Data & Storage",
    stages: ["3 Connectivity", "4 Probing"],
    role: "Resilient external metrics capture",
    contribution: "Reads aggregate-only evaluation statistics from local Docker PostgreSQL containers when an external target's LLM provider key is unavailable—without copying raw user records.",
    modules: "backend/app/engine/docker_db_snapshot.py",
  },
  {
    name: "PyJWT & RBAC Tenant Isolation",
    version: "2.8+",
    layer: "Security & Evidence",
    stages: ["6 Vault"],
    role: "Authentication & multi-tenant access control",
    contribution: "Issues signed session tokens for Tenant and Provider roles, supports audited provider support-view impersonation, and isolates every target, scorecard, and recommendation per tenant.",
    modules: "backend/app/auth.py, routers/auth.py",
  },
  {
    name: "Privacy Guard & Encrypted Credential Store",
    version: "PII Masking + Cipher Vault",
    layer: "Security & Evidence",
    stages: ["4 Probing", "6 Vault"],
    role: "Data minimization & secret protection",
    contribution: "Masks sensitive patterns from uploaded test packs before probing and encrypts stored API keys and application login credentials at rest.",
    modules: "backend/app/agents/privacy.py, backend/app/secrets.py",
    scalePath: "Microsoft Presidio PII analyzer + HashiCorp Vault / KMS",
  },
  {
    name: "SHA-256 Evidence Sealer & Audit Trail",
    version: "Tamper-Evident Packs",
    layer: "Security & Evidence",
    stages: ["6 Vault", "7 Remediation"],
    role: "Cryptographic scorecard integrity",
    contribution: "Computes SHA-256 digests over every certification pack and records every registration, certification, comparison, and deletion in an immutable tenant audit log.",
    modules: "backend/app/agents/certify.py, auth.py",
  },
  {
    name: "Async Background Job & Recovery Runner",
    version: "Live Progress Streaming",
    layer: "Testing, CLI & Ops",
    stages: ["4 Probing"],
    role: "Non-blocking certification execution",
    contribution: "Runs live multi-probe certification jobs asynchronously, streams probe-by-probe stage progress to the UI, and automatically recovers stale jobs after server restarts.",
    modules: "backend/app/jobs.py, backend/app/main.py",
  },
  {
    name: "Typer CLI",
    version: "0.12+",
    layer: "Testing, CLI & Ops",
    stages: ["4 Probing", "6 Vault"],
    role: "Command-line operations & CI integration",
    contribution: "Enables headless target inspection, certification execution, and automated CI/CD gating workflows directly from the terminal.",
    modules: "backend/app/cli.py",
  },
  {
    name: "Pytest & FastAPI TestClient",
    version: "Automated Verification Suite",
    layer: "Testing, CLI & Ops",
    stages: ["2 Governance", "5 Comparison", "6 Vault", "7 Remediation"],
    role: "End-to-end backend regression testing",
    contribution: "Continuously verifies catalog completeness, scoring rules, regulatory weight floors, multi-tenant isolation, dynamic comparison matrices, bulk deletion, and audit recommendations.",
    modules: "backend/tests/test_*.py",
  },
];

const LAYER_TAG: Record<StackItem["layer"], string> = {
  "Frontend & UI": "p2",
  "Backend & API": "p1",
  "AI Evaluation & Regulatory Engine": "red",
  "Data & Storage": "amb",
  "Security & Evidence": "grn",
  "Testing, CLI & Ops": "gry",
};

const LAYERS: Array<"All" | StackItem["layer"]> = [
  "All",
  "Frontend & UI",
  "Backend & API",
  "AI Evaluation & Regulatory Engine",
  "Data & Storage",
  "Security & Evidence",
  "Testing, CLI & Ops",
];

export function ToolsTechStacks() {
  const ui = useUI();
  const [layer, setLayer] = useState<"All" | StackItem["layer"]>("All");
  const filtered = layer === "All" ? TECH_STACK : TECH_STACK.filter((item) => item.layer === layer);

  return (
    <>
      <PageTitle
        title="Power by Tools & Tech Stacks"
        sub="Every tool, framework, compliance engine, and security primitive powering PRAVIA — mapped directly to its contribution across the AI certification application journey."
        right={
          <button
            className="btn"
            onClick={() => {
              download(
                "pravia_tools_and_tech_stacks.json",
                JSON.stringify({ journey_stages: JOURNEY_STAGES, tech_stack: TECH_STACK }, null, 2)
              );
              ui.toast("Tools & Tech Stacks JSON exported");
            }}
          >
            ⇩ Export Stack JSON
          </button>
        }
      />

      <div className="grid g4">
        <Kpi v={`${TECH_STACK.length}`} l="Core tools & technologies" c="#0f766e" />
        <Kpi v={`${LAYERS.length - 1}`} l="Architecture layers" />
        <Kpi v={`${JOURNEY_STAGES.length}`} l="End-to-end application journey stages" c="#2563eb" />
        <Kpi v="9 · 5 · ≥55%" l="Jurisdictions · Sectors · Regulatory floor" c="#dc2626" />
      </div>

      <ST>Contribution Across the Application Journey</ST>
      <div className="grid g3">
        {JOURNEY_STAGES.map((st) => (
          <div key={st.step} className="card" style={{ borderTop: "4px solid var(--teal)" }}>
            <div className="pill-num">STAGE {st.step}</div>
            <h3 style={{ margin: "4px 0 6px", fontSize: 14.5 }}>{st.title}</h3>
            <p style={{ fontSize: 12.5, margin: "0 0 8px" }}>{st.summary}</p>
            <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
              {st.tools.map((tool) => (
                <Tag key={tool} kind="p1">{tool}</Tag>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
        <ST>Tools &amp; Tech Stack Explorer ({filtered.length} of {TECH_STACK.length})</ST>
        <div className="filters" style={{ margin: 0 }}>
          <Chips
            value={layer}
            onChange={(v) => setLayer(v as "All" | StackItem["layer"])}
            items={LAYERS.map((l) => ({
              v: l,
              l: l === "All" ? `All layers (${TECH_STACK.length})` : l,
            }))}
          />
        </div>
      </div>

      <div className="grid g2 mt">
        {filtered.map((item) => (
          <div key={item.name} className="card">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15 }}>{item.name}</h3>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{item.role}</div>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <Tag kind={LAYER_TAG[item.layer]}>{item.layer}</Tag>
                <Tag kind="gry">{item.version}</Tag>
              </div>
            </div>
            <p style={{ fontSize: 12.8, margin: "10px 0 8px", color: "var(--ink2)" }}>{item.contribution}</p>
            <div className="row" style={{ gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
              {item.stages.map((s) => (
                <Tag key={s} kind="p2">Stage {s}</Tag>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              <b>Modules:</b> <code>{item.modules}</code>
              {item.scalePath && (
                <div style={{ marginTop: 3 }}>
                  <b>Enterprise scale path:</b> {item.scalePath}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <ST>Summary Contribution Matrix</ST>
      <div style={{ overflowX: "auto" }}>
        <table className="t">
          <tbody>
            <tr>
              <th>Tool / Tech Stack</th>
              <th>Layer</th>
              <th>Journey Stage(s)</th>
              <th>Contribution to Application Journey</th>
              <th>Implementation</th>
            </tr>
            {filtered.map((item) => (
              <tr key={item.name}>
                <td>
                  <b>{item.name}</b>
                  <div className="muted" style={{ fontSize: 11 }}>{item.version}</div>
                </td>
                <td><Tag kind={LAYER_TAG[item.layer]}>{item.layer}</Tag></td>
                <td style={{ fontSize: 11.8 }}>{item.stages.join(" · ")}</td>
                <td style={{ fontSize: 12.2 }}>{item.contribution}</td>
                <td style={{ fontSize: 11.5 }}><code>{item.modules}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
