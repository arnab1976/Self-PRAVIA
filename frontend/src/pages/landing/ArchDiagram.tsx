import { useEffect, useRef, useState } from "react";

// Animated solution architecture: request packets flow tenant -> gateway -> control plane -> agents -> engines -> evidence.
export const ARCH_STEPS = [
  { g: "s1", t: "Tenant submits a run", d: "A user in Tenant A, B or C starts an evaluation from the web console, CLI/SDK or a CI/CD pipeline." },
  { g: "s2", t: "Gateway isolates tenant", d: "The API gateway signs the user in (SSO), checks role and quota, and tags every record with the tenant ID." },
  { g: "s3", t: "Control plane plans", d: "The Orchestrator Agent builds the run plan; the suite, policy gates and cost profile for this tenant are loaded." },
  { g: "s4", t: "Agents execute", d: "Specialist agents generate steady and burst traffic, score quality, test agent behaviour and mask personal data." },
  { g: "s5", t: "Engines answer", d: "The same requests hit every target: Ollama, vLLM, SGLang, TensorRT-LLM, LMDeploy, Modular MAX or cloud APIs." },
  { g: "s6", t: "Evidence returned", d: "Metrics land in the tenant's data partition; the Evidence Scribe signs the pack and the gate decision goes back to the tenant." },
];

const PATHS: Record<string, string> = {
  p1: "M170,98 L205,98 L345,98 L380,140 L510,140 L545,88 L685,88 L720,158 L870,158 L905,131",
  p2: "M170,178 L205,178 L345,178 L380,170 L510,170 L545,158 L685,158 L720,88 L870,88 L905,185",
  p3: "M170,258 L205,258 L345,258 L380,205 L510,205 L545,228 L685,228 L720,228 L870,228 L905,239",
  p4: "M980,433 L980,476 L582,476 L582,495",
  p5: "M996,495 L996,454 L275,454 L275,366",
  p6: "M170,412 L340,412 L380,288",
  p7: "M95,444 L95,575 L858,575 L858,559",
};
const COLORS: Record<string, string> = { p1: "#2dd4bf", p2: "#60a5fa", p3: "#4ade80", p4: "#a78bfa", p5: "#fbbf24", p6: "#f472b6", p7: "#f472b6" };

function Box({ x, y, w, h, t, s, c, g, hl }: { x: number; y: number; w: number; h: number; t: string; s?: string; c: string; g: string; hl: string }) {
  return (
    <g className={`abox ${hl === g ? "hl" : ""}`}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill="#0f1d3a" stroke={c} strokeWidth={1.4} />
      <text x={x + w / 2} y={y + (s ? h / 2 - 2 : h / 2 + 4)} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#fff">{t}</text>
      {s && <text x={x + w / 2} y={y + h / 2 + 12} textAnchor="middle" fontSize={9.5} fill="#94a3b8">{s}</text>}
    </g>
  );
}
const Col = ({ x, w, t, c }: { x: number; w: number; t: string; c: string }) => (
  <g><rect x={x - 8} y={22} width={w + 16} height={428} rx={10} fill="rgba(255,255,255,.025)" /><text x={x + w / 2} y={40} textAnchor="middle" fontSize={10} fontWeight={800} letterSpacing={1} fill={c}>{t}</text></g>
);

export default function ArchDiagram() {
  const [i, setI] = useState(0);
  const [run, setRun] = useState(true);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => setI((x) => (x + 1) % ARCH_STEPS.length), 2800);
    return () => clearInterval(t);
  }, [run]);
  useEffect(() => { if (run) svg.current?.unpauseAnimations(); else svg.current?.pauseAnimations(); }, [run]);
  const hl = ARCH_STEPS[i].g;
  const B = (x: number, y: number, w: number, h: number, t: string, s: string, c: string, g: string) => <Box key={`${x}-${y}`} {...{ x, y, w, h, t, s, c, g, hl }} />;
  return (
    <div className={`archwrap ${run ? "" : "paused"}`}>
      <svg ref={svg} viewBox="0 0 1080 590" width="100%" style={{ display: "block" }}>
        <Col x={20} w={150} t="TENANTS" c="#fbbf24" /><Col x={205} w={140} t="EXPERIENCE" c="#60a5fa" /><Col x={380} w={130} t="GATEWAY" c="#f472b6" />
        <Col x={545} w={140} t="CONTROL PLANE" c="#cbd5e1" /><Col x={720} w={150} t="EXECUTION AGENTS" c="#2dd4bf" /><Col x={905} w={150} t="ENGINES UNDER TEST" c="#fb923c" />
        <rect x={370} y={462} width={700} height={118} rx={12} fill="rgba(124,58,237,.12)" stroke="rgba(167,139,250,.4)" />
        <text x={382} y={481} fontSize={10} fontWeight={800} letterSpacing={1} fill="#c4b5fd">DATA, OBSERVABILITY &amp; EVIDENCE (partitioned per tenant)</text>
        {Object.entries(PATHS).map(([k, d]) => (<g key={k}><path id={k} d={d} fill="none" stroke={COLORS[k]} strokeOpacity={0.25} strokeWidth={2} /><path d={d} fill="none" stroke={COLORS[k]} strokeOpacity={0.6} strokeWidth={1.6} className="flowline" /></g>))}
        {B(20, 70, 150, 56, "Tenant A", "Acme Bank", "#fbbf24", "s1")}{B(20, 150, 150, 56, "Tenant B", "MediCore Health", "#fbbf24", "s1")}{B(20, 230, 150, 56, "Tenant C", "ShopSphere Retail", "#fbbf24", "s1")}
        {B(20, 380, 150, 64, "Provider Console", "tenants, billing, health", "#f59e0b", "s2")}
        {B(205, 70, 140, 56, "Web Console", "React", "#60a5fa", "s1")}{B(205, 150, 140, 56, "CLI / SDK", "suites-as-code", "#60a5fa", "s1")}{B(205, 230, 140, 56, "CI/CD Gate", "PR checks", "#60a5fa", "s1")}{B(205, 310, 140, 56, "Report Portal", "evidence packs", "#60a5fa", "s6")}
        {B(380, 110, 130, 120, "API Gateway", "SSO, RBAC", "#f472b6", "s2")}<text x={445} y={205} textAnchor="middle" fontSize={9.5} fill="#f9a8d4">tenant isolation</text>{B(380, 260, 130, 56, "Tenant Registry", "plans & quotas", "#f472b6", "s2")}
        {B(545, 60, 140, 56, "Run Orchestrator", "plans the DAG", "#cbd5e1", "s3")}{B(545, 130, 140, 56, "Suite Registry", "versioned + hashed", "#cbd5e1", "s3")}{B(545, 200, 140, 56, "Policy & Gates", "thresholds, SLOs", "#cbd5e1", "s3")}{B(545, 270, 140, 56, "Cost Model", "CAOR", "#cbd5e1", "s3")}
        {B(720, 60, 150, 56, "Quality Judge", "scores answers", "#2dd4bf", "s4")}{B(720, 130, 150, 56, "Load & Burst", "steady + bursts", "#2dd4bf", "s4")}{B(720, 200, 150, 56, "Agent Harness", "tools, pass^k", "#2dd4bf", "s4")}{B(720, 270, 150, 56, "Privacy Guard", "masks PII", "#2dd4bf", "s4")}{B(720, 340, 150, 56, "Trust Studio", "human drills", "#2dd4bf", "s4")}
        {["Ollama", "vLLM", "SGLang", "TensorRT-LLM", "LMDeploy", "Modular MAX", "Cloud APIs"].map((n, k) => B(905, 55 + k * 54, 150, 44, n, "", "#fb923c", "s5"))}
        {[["PostgreSQL", "tenants, runs (RLS)"], ["ClickHouse", "per-request metrics"], ["Object Store", "traces, datasets"], ["Telemetry", "Prometheus + DCGM"], ["Evidence Vault", "signed packs"]].map(([a, b], k) => B(380 + k * 138, 495, 128, 64, a, b, "#a78bfa", "s6"))}
        {Object.keys(PATHS).map((k, idx) => {
          const dur = k === "p4" || k === "p6" ? 3.2 : k === "p5" ? 4.5 : k === "p7" ? 5 : 6;
          return [0, dur / 2].map((b) => { const bg = (b + idx * 0.35).toFixed(2); return (
            <circle key={`${k}${b}`} r={5} fill={COLORS[k]} visibility="hidden" style={{ filter: `drop-shadow(0 0 4px ${COLORS[k]})` }}>
              <set attributeName="visibility" to="visible" begin={`${bg}s`} />
              <animateMotion dur={`${dur}s`} begin={`${bg}s`} repeatCount="indefinite"><mpath href={`#${k}`} /></animateMotion>
            </circle>); });
        })}
      </svg>
      <div className="row" style={{ justifyContent: "space-between", marginTop: 10, flexWrap: "nowrap" }}>
        <div className="archsteps" style={{ flex: 1 }}>{ARCH_STEPS.map((s, k) => <div key={k} className={k === i ? "on" : ""} onClick={() => { setRun(false); setI(k); }}><b style={{ color: "#5eead4" }}>{k + 1}</b> {s.t}</div>)}</div>
        <button className="btn sm" style={{ marginLeft: 10, background: "rgba(255,255,255,.08)", color: "#fff", borderColor: "rgba(255,255,255,.2)" }} onClick={() => setRun(!run)}>{run ? "❚❚ Pause" : "▶ Play"}</button>
      </div>
      <div style={{ marginTop: 10, fontSize: 13.5, color: "#e2e8f0", minHeight: 40 }}><b style={{ color: "#5eead4" }}>Step {i + 1}: {ARCH_STEPS[i].t}.</b> {ARCH_STEPS[i].d}</div>
    </div>
  );
}
