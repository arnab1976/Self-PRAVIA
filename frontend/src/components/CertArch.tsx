// Animated certification architecture: follows one certification through six steps.
// Same layout as the single-file portal; boxes not involved in the current step are dimmed.
import { ReactNode, useEffect, useState } from "react";
import { D } from "../lib/catalog";
import { CATS, TYPES } from "../lib/targets";

export const ARCH_STEPS = [
  { on: ["tn", "gw"], t: "Register the AI system", d: "A tenant user registers a target - for example a chatbot, an agent or an inference engine - through the console, API or a CI/CD pipeline. The gateway signs them in, checks role and quota, and tags everything with the tenant ID." },
  { on: ["cp"], t: "Classify & load the test profile", d: "The Target Classifier places the system in exactly one of the 27 types. The Test Profile Agent loads that type's parameters and pass rules, plus any stricter rules the tenant set. The Orchestrator plans the run." },
  { on: ["ex", "tg", "pv"], t: "Screen data & connect", d: "The Privacy Guard masks personal data in the test items. The Connector reaches the target's endpoint and records the exact version under test." },
  { on: ["ex", "tg", "ms"], t: "Agents run the tests", d: "Measuring agents test the target: the Quality Judge checks answers, the Agent Tester runs tasks, Load & Burst sends peak traffic, the Cost Analyst works out cost per good result - plus vision, voice, retrieval or ML scorers where needed." },
  { on: ["sc"], t: "Score & decide", d: "The Scorecard Agent turns measurements into a score out of 100. The Policy Gate applies the status rules: any broken critical rule means FAIL, whatever the score. In regression mode, anything that got worse is flagged." },
  { on: ["ev", "ret", "tn"], t: "Seal, store & monitor", d: "The Evidence Scribe signs the scorecard and stores it in the tenant's own vault. The result goes back to the tenant, and monitored targets are re-tested on a schedule." },
];
const ORB = [[94, 40], [516, 40], [516, 170], [802, 40], [1013, 40], [1013, 200]];
const SHORT: Record<string, string> = { A: "Complete AI apps", B: "Building blocks", C: "Traditional ML", D: "Infrastructure", E: "People using AI" };

const T = ({ x, y, s = 12.5, w = 700, c = "#0f172a", a = "start", children }: { x: number; y: number; s?: number; w?: number; c?: string; a?: "start" | "middle" | "end"; children: ReactNode }) =>
  <text x={x} y={y} fontSize={s} fontWeight={w} fill={c} textAnchor={a}>{children}</text>;
const Box = ({ x, y, w, h, fill, stroke }: { x: number; y: number; w: number; h: number; fill: string; stroke: string }) =>
  <rect x={x} y={y} width={w} height={h} rx={12} fill={fill} stroke={stroke} strokeWidth={1.5} />;
const Chip = ({ x, y, w, c, children }: { x: number; y: number; w: number; c: string; children: ReactNode }) =>
  <g><rect x={x} y={y} width={w} height={28} rx={7} fill="#fff" stroke={c} /><T x={x + w / 2} y={y + 18} s={11} w={500} a="middle">{children}</T></g>;
const Arrow = ({ d }: { d: string }) => <path d={d} fill="none" stroke="#64748b" strokeWidth={1.8} markerEnd="url(#ah)" />;

function ArchSVG({ step }: { step: number }) {
  const on = ARCH_STEPS[step].on;
  const dim = (k: string) => {
    if (k === "pv" || k === "ms") return on.includes("ex") && !on.includes(k) ? "dim" : "";
    return !on.includes(k) ? "dim" : "";
  };
  return (
    <svg className="arch2" viewBox="0 0 1120 428" width="100%">
      <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#64748b" /></marker></defs>
      <g className={dim("tn")}><Box x={14} y={40} w={160} h={230} fill="#f0fdfa" stroke="#0f9488" /><T x={94} y={64} s={13} w={800} c="#0f766e" a="middle">Tenants</T>
        {["Acme Bank", "MediCore Health", "ShopSphere Retail"].map((n, i) => <g key={n}><rect x={30} y={80 + i * 58} width={128} height={44} rx={8} fill="#fff" stroke="#99f6e4" /><T x={94} y={98 + i * 58} s={11.5} a="middle">{n}</T><T x={94} y={113 + i * 58} s={9.5} w={500} c="#64748b" a="middle">own vault · own data</T></g>)}</g>
      <g className={dim("pc")}><Box x={14} y={300} w={160} h={70} fill="#fffbeb" stroke="#d97706" /><T x={94} y={328} w={800} c="#92400e" a="middle">Provider console</T><T x={94} y={346} s={10} w={500} c="#92400e" a="middle">tenants · plans · audit</T></g>
      <g className={dim("gw")}><Box x={200} y={40} w={120} h={330} fill="#eff6ff" stroke="#2563eb" /><T x={260} y={66} w={800} c="#1d4ed8" a="middle">API gateway</T>
        {["SSO sign-in", "Roles", "Quotas", "Tenant ID", "on every", "record"].map((x, i) => <T key={x} x={260} y={96 + i * 20} s={10.5} w={500} c="#1e3a8a" a="middle">{x}</T>)}</g>
      <g className={dim("cp")}><Box x={346} y={40} w={340} h={108} fill="#f5f3ff" stroke="#7c3aed" /><T x={362} y={62} w={800} c="#6d28d9">Control plane</T>
        <Chip x={362} y={76} w={100} c="#7c3aed">Target Classifier</Chip><Chip x={470} y={76} w={100} c="#7c3aed">Test Profile</Chip><Chip x={578} y={76} w={96} c="#7c3aed">Orchestrator</Chip>
        <T x={362} y={132} s={10.5} w={500} c="#6d28d9">{`${TYPES.length} types · ${TYPES.reduce((a, t) => a + t.params.length, 0)} parameters · tighten-only rules`}</T></g>
      <g className={dim("ex")}><Box x={346} y={170} w={340} h={200} fill="#fff7ed" stroke="#ea580c" /><T x={362} y={192} w={800} c="#c2410c">Agent execution plane</T>
        <g className={dim("pv")}><Chip x={362} y={204} w={154} c="#ea580c">Privacy Guard</Chip><Chip x={522} y={204} w={152} c="#ea580c">Connector</Chip></g>
        <g className={dim("ms")}><Chip x={362} y={242} w={100} c="#ea580c">Quality Judge</Chip><Chip x={470} y={242} w={100} c="#ea580c">Agent Tester</Chip><Chip x={578} y={242} w={96} c="#ea580c">Load &amp; Burst</Chip>
          <Chip x={362} y={280} w={100} c="#ea580c">Cost Analyst</Chip><Chip x={470} y={280} w={100} c="#ea580c">Trust Calibration</Chip><Chip x={578} y={280} w={96} c="#ea580c">Vision · Voice</Chip>
          <Chip x={362} y={318} w={154} c="#ea580c">Retrieval scorer (add-on)</Chip><Chip x={522} y={318} w={152} c="#ea580c">ML scorer (add-on)</Chip></g></g>
      <g className={dim("tg")}><Box x={712} y={40} w={180} h={330} fill="#f8fafc" stroke="#475569" /><T x={802} y={64} w={800} c="#334155" a="middle">Targets under test</T>
        {CATS.map((c: any, i: number) => <g key={c.id}><rect x={726} y={78 + i * 57} width={152} height={48} rx={8} fill={c.color + "14"} stroke={c.color} /><T x={802} y={98 + i * 57} s={10.5} w={800} c={c.color} a="middle">{`${c.id} · ${SHORT[c.id]}`}</T><T x={802} y={113 + i * 57} s={9.5} w={500} c="#475569" a="middle">{`${TYPES.filter((x: any) => x.cat === c.id).length} types`}</T></g>)}</g>
      <g className={dim("sc")}><Box x={918} y={40} w={190} h={140} fill="#ecfdf5" stroke="#059669" /><T x={1013} y={64} w={800} c="#047857" a="middle">Scorecard &amp; gate</T>
        <Chip x={934} y={76} w={158} c="#059669">Scorecard Agent</Chip><Chip x={934} y={110} w={158} c="#059669">Policy Gate · Regression</Chip>
        {[["PASS", "#059669", 934, 48], ["WARN", "#d97706", 988, 48], ["FAIL", "#dc2626", 1042, 50]].map(([l, c, x, w]) => <g key={l as string}><rect x={x as number} y={146} width={w as number} height={22} rx={6} fill={c as string} /><T x={(x as number) + (w as number) / 2} y={161} s={10} w={800} c="#fff" a="middle">{l}</T></g>)}</g>
      <g className={dim("ev")}><Box x={918} y={200} w={190} h={170} fill="#f0f9ff" stroke="#0284c7" /><T x={1013} y={224} w={800} c="#0369a1" a="middle">Evidence vault</T><T x={1013} y={240} s={10} w={500} c="#0369a1" a="middle">one per tenant</T>
        <Chip x={934} y={252} w={158} c="#0284c7">Evidence Scribe (sign)</Chip><Chip x={934} y={288} w={158} c="#0284c7">Scorecard history</Chip><Chip x={934} y={324} w={158} c="#0284c7">Scheduled monitoring</Chip></g>
      <Arrow d="M174,155 L198,155" /><Arrow d="M320,94 L344,94" /><Arrow d="M516,148 L516,168" /><Arrow d="M686,250 L710,250" /><Arrow d="M710,290 L688,290" />
      <Arrow d="M688,180 L700,180 L700,22 L905,22 L905,100 L916,100" /><Arrow d="M1013,180 L1013,198" />
      <g className={dim("ret")}><Arrow d="M1013,370 L1013,400 L4,400 L4,155 L12,155" /><T x={560} y={418} s={11} w={600} c="#0369a1" a="middle">signed scorecard returned to the tenant</T></g>
      <circle className="orb" cx={ORB[step][0]} cy={ORB[step][1]} r={9} fill="#0f9488" opacity={0.9}><animate attributeName="r" values="7;11;7" dur="1.2s" repeatCount="indefinite" /></circle>
    </svg>
  );
}

export default function CertArch() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setStep((s) => (s + 1) % ARCH_STEPS.length), 3200);
    return () => clearInterval(t);
  }, [playing]);
  const s = ARCH_STEPS[step];
  return (
    <div>
      <div className="card" style={{ padding: "16px 18px" }}>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}><b>Follow one certification</b>
          <div className="row"><button className="btn sm" onClick={() => setPlaying(!playing)}>{playing ? "❚❚ Pause" : "▶ Play"}</button><button className="btn sm" onClick={() => { setStep(0); setPlaying(true); }}>↻ Restart</button></div></div>
        <ArchSVG step={step} />
      </div>
      <div className="asteps">{ARCH_STEPS.map((x, i) => <div key={i} className={`astep ${i === step ? "on" : ""}`} onClick={() => { setStep(i); setPlaying(false); }}><span className="n">{i + 1}</span><b>{x.t}</b></div>)}</div>
      <div className="adesc"><span className="pill-num">STEP {step + 1} OF {ARCH_STEPS.length}</span><h3 style={{ margin: "4px 0 6px" }}>{s.t}</h3><p style={{ margin: 0, fontSize: 13.5 }}>{s.d}</p></div>
    </div>
  );
}

export const AGENT_COUNT = D.agents.length;
