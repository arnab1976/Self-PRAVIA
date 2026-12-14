import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BarChart, Donut, LineChart } from "../../components/charts";
import { Sim, Slider, Tag, useUI } from "../../components/ui";
import { api, download } from "../../lib/api";
import { agentById, D, GPUS, SIM, ucById } from "../../lib/catalog";
import type { QuestionRow, RulesResult, ServerRow, TrafficPatch } from "../../lib/intake";
import { useApi } from "../../lib/useApi";
import { SourceIntake } from "./SourceIntake";

const STEPS = ["The question", "The systems", "Normal day", "Busy hour", "The score", "The decision"];
type Ev = { ts: string; agent_id: string; agent: string; message: string; level: string };
const PHASE_AGENTS: Record<string, string[]> = { validate: ["orchestrator", "suite", "privacy", "connector"], traffic: ["traffic", "telemetry"], score: ["judge", "agenttest", "cost", "roi", "trust", "drift"], decide: ["gate", "scribe"] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Everyday names for the checks that run in the side panel. */
const JOB: Record<string, string> = {
  orchestrator: "Runs the check",
  suite: "Prepares the questions",
  connector: "Checks the systems",
  traffic: "Sends the traffic",
  judge: "Marks the answers",
  telemetry: "Records speed",
  agenttest: "Retests the assistant",
  cost: "Prices a good answer",
  roi: "Builds the business case",
  gate: "Applies your rules",
  privacy: "Protects private data",
  trust: "Tests if people catch mistakes",
  drift: "Watches for change",
  scribe: "Writes the evidence",
};

const ENGINE_PLAIN: Record<string, string> = {
  vllm: "A fast server you run on your own computers.",
  sglang: "Another server you run yourself. Often quicker when the same questions come back.",
  ollama: "Simple to run. Usually slower when many people ask at once.",
  cloud: "A paid service. You do not run the computers; you pay for each answer.",
  trtllm: "A server tuned for NVIDIA chips. Fast, and more work to set up.",
  lmdeploy: "A server you run yourself, built for high volume.",
  max: "A Modular server you run yourself.",
};

type Guide = { name: string; question: string; who: string; when: string; does: string[]; bring: string[]; result: string };
const GUIDE: Record<string, Guide> = {
  "UC-01": {
    name: "Compare ways to run the same model",
    question: "Which server should we use, if the answers have to stay good when it gets busy?",
    who: "The team that runs the model",
    when: "Do this first",
    does: [
      "Send the same questions to each server. The model does not change, only the way it is served.",
      "Watch a normal day, then a rush, on every server.",
      "Compare answer quality, speed, and what a good on-time answer costs.",
    ],
    bring: [
      "The model you want to serve.",
      "Two or more servers to compare (this card starts with vLLM, SGLang and Ollama).",
      "A set of real questions and answers you already trust.",
      "Your quality bar and your speed promise (the sliders below).",
    ],
    result: "A side-by-side report and one recommended setup, so the choice is not made on speed alone.",
  },
  "UC-02": {
    name: "Get ready for a busy day",
    question: "A campaign, month-end or enrolment rush is coming. Will it hold, and what is the cheapest setup that holds?",
    who: "The platform team, with finance",
    when: "Do this first",
    does: [
      "Replay a realistic busy hour, then turn the rush up.",
      "Watch how many questions fail, how the queue builds, and how long recovery takes.",
      "Find the smallest number of copies that still meets the speed promise.",
    ],
    bring: [
      "A picture of the busy day, or a realistic sample of those questions.",
      "The speed promise you must keep.",
      "What one computer costs per hour, so the cheapest safe setup can be named.",
      "The servers you would actually scale (this card starts with vLLM and SGLang, and a harder rush).",
    ],
    result: "How many copies you need, and what that capacity costs.",
  },
  "UC-03": {
    name: "Stop a bad change before users see it",
    question: "Someone changed the prompt, the model, or a setting. Is this release better or worse than the last one we approved?",
    who: "The person shipping the AI feature",
    when: "Before go-live",
    does: [
      "Run the same questions as the last approved release.",
      "Mark which answers got better and which got worse.",
      "Pass or fail the change against the rules below.",
    ],
    bring: [
      "The change being released (a new prompt, model version, or setting).",
      "The last approved result, so this run has something to compare with.",
      "The same question set as last time. A different set would make the comparison meaningless.",
      "One system under test (this card starts with vLLM only).",
    ],
    result: "A pass or fail on the change, with the answers that regressed, saved as evidence.",
  },
  "UC-04": {
    name: "Certify an assistant before it acts for people",
    question: "This assistant books, answers claims, or calls other systems. Will it do the right thing every time, not just in a demo?",
    who: "The person building the assistant, and the risk team",
    when: "Before go-live",
    does: [
      "Run scripted conversations against the tools the assistant is allowed to use.",
      "Repeat each conversation five times. One lucky success does not count.",
      "Check the tool it picked, the details it filled in, whether it remembered the conversation, and whether it finished.",
      "Flag anything unsafe.",
    ],
    bring: [
      "The tasks the assistant must complete, written as short scenarios.",
      "The tools it may call, and what a correct call looks like.",
      "A rule for what 'unsafe' means (for example, approving a payment it should refuse).",
      "The model behind the assistant (this card starts with SGLang and vLLM).",
    ],
    result: "A reliability score, and a list of how it fails: wrong tool, bad details, broken format, lost context, or a loop.",
  },
  "UC-05": {
    name: "Choose a model or a vendor",
    question: "Should we buy an API, run an open model ourselves, or use a model we trained?",
    who: "Leadership, procurement, and the platform team",
    when: "Before go-live",
    does: [
      "Run your own questions against every candidate. Not the vendor's demo set.",
      "Put self-hosted computer cost and API prices on the same scale.",
      "Record where the data is allowed to sit.",
    ],
    bring: [
      "The shortlist: vendors, open models, or a model you trained.",
      "Questions from your own work, including ones the vendor has not seen.",
      "Prices, and the rule for where data may be stored.",
      "This card starts with a server you run (vLLM) against a paid cloud API.",
    ],
    result: "A scorecard for quality, speed, cost and risk, so the buying decision can be repeated later.",
  },
  "UC-06": {
    name: "Show whether the AI is worth the money",
    question: "For a business case or a quarterly review: is this process actually better, and what did that cost?",
    who: "The process owner, with finance",
    when: "Once it is in use",
    does: [
      "Compare the process before and after: time taken, errors, and work that had to be redone.",
      "Note capacity freed, and any change in customer outcome.",
      "Count policy incidents, not only the hours saved.",
    ],
    bring: [
      "The process being reviewed, and the period the review covers.",
      "Before-and-after figures: cycle time, error rate, rework, and cost.",
      "Any customer measure you are willing to stand behind (for example satisfaction or conversion).",
      "The system that runs the process (this card starts with vLLM).",
    ],
    result: "A value scorecard tied to the evidence, with a range rather than one optimistic number.",
  },
  "UC-07": {
    name: "See if staff can catch a bad answer",
    question: "We are giving assistants to a lot of people. When the assistant is wrong, do they notice?",
    who: "Enablement, learning, and risk",
    when: "Once it is in use",
    does: [
      "Place a few known-wrong or unsafe answers into the review queue, without labelling them.",
      "Measure who catches them, who approves them by mistake, and how long that takes.",
      "Place each team on a simple scale and schedule a drill where the score is weak.",
    ],
    bring: [
      "The teams in the rollout.",
      "A set of answers that are known to be wrong or unsafe.",
      "The review queue people already use. A separate test tool will not show real habits.",
      "One live assistant to sample from (this card starts with vLLM).",
    ],
    result: "A map of which teams are ready, and which ones need practice.",
  },
  "UC-08": {
    name: "Keep checking after go-live",
    question: "The model is already live. Are the questions, the traffic, or the source data drifting?",
    who: "The platform team and model risk",
    when: "Once it is in use",
    does: [
      "Sample live questions after private details are removed.",
      "Repeat the rush test on a schedule, not only at launch.",
      "Raise an alert when quality or cost crosses the rules below, and ask for a fresh certification.",
    ],
    bring: [
      "The live system.",
      "A filter that strips private data before a question is stored.",
      "The quality and cost limits that should raise an alert.",
      "The servers still in production (this card starts with vLLM and SGLang).",
    ],
    result: "Alerts, a monthly report, and a clear moment to certify again.",
  },
};

const pct = (v: number) => {
  const n = Math.round(v * 1000) / 10;
  return `${Number.isInteger(n) ? n.toFixed(0) : n.toFixed(1)}%`;
};
const names = (keys: string[]) => keys.map((k) => SIM[k]?.name || k).join(", ") || "None selected yet";

export default function Journey() {
  const { uc: ucParam } = useParams();
  const nav = useNavigate();
  const ui = useUI();
  const dash = useApi<any>("/api/tenant/dashboard");
  const [step, setStep] = useState(0);
  const [cfg, setCfg] = useState({ uc: "UC-01", targets: ["vllm", "sglang", "ollama"], gpu: "l40s", replicas: 1, q: 0.8, slo: 4000, timeout: 8000, base: 20, burstRps: 120, burstS: 30, bursts: 3, gap: 120, retries: true, duration: 540, minQ: 0.92, maxTo: 0.01, maxRec: 60, maxCaor: 2.0 });
  const [results, setResults] = useState<any[] | null>(null);
  const [flags, setFlags] = useState({ validated: false, steady: false, burst: false, scored: false, decided: false });
  const [final, setFinal] = useState<any>(null);
  const [logs, setLogs] = useState<Ev[]>([]);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<{ file: string; rows: QuestionRow[] } | null>(null);
  const [servers, setServers] = useState<ServerRow[] | null>(null);

  const u = ucById(cfg.uc);
  const g = GUIDE[cfg.uc];
  const plan = dash.data?.plan;

  useEffect(() => { if (ucParam && ucById(ucParam)) pickUC(ucParam); }, [ucParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setResults(null); setFinal(null); setFlags({ validated: false, steady: false, burst: false, scored: false, decided: false }); setStatus({}); setRunId(null); };
  const set = (patch: Partial<typeof cfg>) => { setCfg((c) => ({ ...c, ...patch })); if (results || flags.validated) { reset(); ui.toast("Configuration changed: run reset"); } };
  const snap = (n: number, min: number, max: number, step: number) => {
    const c = Math.min(max, Math.max(min, n));
    const places = (String(step).split(".")[1] || "").length;
    return Number((Math.round(c / step) * step).toFixed(places));
  };
  const loadServers = (_file: string, rows: ServerRow[]) => {
    setServers(rows);
    const patch: Partial<typeof cfg> = { targets: [...new Set(rows.map((r) => r.key))] };
    const gpu = rows.find((r) => r.gpu)?.gpu;
    const replicas = rows.find((r) => r.replicas != null)?.replicas;
    if (gpu) patch.gpu = gpu;
    if (replicas != null) patch.replicas = snap(Number(replicas), 1, 4, 1);
    set(patch);
  };
  const loadTraffic = (_file: string, p: TrafficPatch) => {
    const patch: Partial<typeof cfg> = {};
    if (p.base != null) patch.base = snap(p.base, 5, 80, 1);
    if (p.duration != null) patch.duration = snap(p.duration, 300, 900, 30);
    if (p.burstRps != null) patch.burstRps = snap(p.burstRps, 40, 400, 10);
    if (p.burstS != null) patch.burstS = snap(p.burstS, 10, 90, 5);
    if (p.bursts != null) patch.bursts = snap(p.bursts, 1, 4, 1);
    if (p.gap != null) patch.gap = snap(p.gap, 60, 240, 10);
    set(patch);
  };
  const loadRules = (_file: string, result: RulesResult) => {
    if (result.servers.length) setServers(result.servers);
    const p = result.patch;
    const patch: Partial<typeof cfg> = {};
    if (typeof p.uc === "string" && /^UC-0[1-8]$/.test(p.uc)) patch.uc = p.uc;
    if (Array.isArray(p.targets)) patch.targets = p.targets as string[];
    if (p.q != null) patch.q = snap(Number(p.q), 0.5, 0.99, 0.01);
    if (p.slo != null) patch.slo = snap(Number(p.slo), 1000, 10000, 250);
    if (p.timeout != null) patch.timeout = snap(Number(p.timeout), 2000, 20000, 500);
    if (p.base != null) patch.base = snap(Number(p.base), 5, 80, 1);
    if (p.duration != null) patch.duration = snap(Number(p.duration), 300, 900, 30);
    if (p.burstRps != null) patch.burstRps = snap(Number(p.burstRps), 40, 400, 10);
    if (p.burstS != null) patch.burstS = snap(Number(p.burstS), 10, 90, 5);
    if (p.bursts != null) patch.bursts = snap(Number(p.bursts), 1, 4, 1);
    if (p.gap != null) patch.gap = snap(Number(p.gap), 60, 240, 10);
    if (typeof p.retries === "boolean") patch.retries = p.retries;
    if (p.minQ != null) patch.minQ = snap(Number(p.minQ), 0.8, 0.99, 0.005);
    if (p.maxTo != null) patch.maxTo = snap(Number(p.maxTo), 0.001, 0.1, 0.001);
    if (p.maxRec != null) patch.maxRec = snap(Number(p.maxRec), 10, 300, 5);
    if (p.maxCaor != null) patch.maxCaor = snap(Number(p.maxCaor), 0.1, 5, 0.1);
    if (typeof p.gpu === "string") patch.gpu = p.gpu;
    if (p.replicas != null) patch.replicas = snap(Number(p.replicas), 1, 4, 1);
    set(patch);
  };
  const pickUC = (id: string) => { const x = ucById(id); setCfg((c) => ({ ...c, uc: id, targets: [...x.preset.targets], burstRps: x.preset.burst })); reset(); };

  const spec = useMemo(() => ({
    use_case: cfg.uc, suite: `suite-${cfg.uc.toLowerCase()}`, ...(questions ? { dataset: questions.file } : {}),
    targets: cfg.targets.map((k) => {
      const found = servers?.find((r) => r.key === k);
      return { key: k, adapter: k === "ollama" ? "ollama" : k === "cloud" ? "cloud" : "openai_compat", ...(found?.url ? { url: found.url } : {}), ...(found?.model ? { model: found.model } : {}) };
    }),
    quality: { pass_threshold_Q: cfg.q }, latency_slo: { ttft_ms_p95: 800, e2e_ms_p95: cfg.slo, client_timeout_ms: cfg.timeout },
    load: { steady: { rate_rps: cfg.base, duration_s: cfg.duration }, burst: { base_rps: cfg.base, burst_rps: cfg.burstRps, burst_s: cfg.burstS, bursts: cfg.bursts, gap_s: cfg.gap }, client_retry: { max_retries: cfg.retries ? 2 : 0, backoff: "exponential" } },
    gates: { min_quality_pass_rate: cfg.minQ, max_timeout_rate: cfg.maxTo, max_recovery_s: cfg.maxRec, max_caor_usd_per_1k: cfg.maxCaor },
    gpu_profile: cfg.gpu, replicas: cfg.replicas,
  }), [cfg, questions, servers]);

  const play = async (events: Ev[], only?: string[]) => {
    for (const e of events.filter((x) => !only || only.includes(x.agent_id))) {
      setStatus((s) => ({ ...s, [e.agent_id]: "run" }));
      setLogs((l) => [...l, e]);
      await sleep(180);
      setStatus((s) => ({ ...s, [e.agent_id]: "done" }));
    }
  };
  const stage = async (phases: string[], showOnly?: string[]) => {
    setBusy(true);
    try {
      const r = await api<any>("/api/runs/stage", { body: { spec, phases, run_id: runId } });
      setRunId(r.run_id);
      await play(r.events, showOnly);
      return r;
    } catch (e: any) { ui.toast(e.message); setLogs((l) => [...l, { ts: new Date().toISOString(), agent_id: "orchestrator", agent: "Run Orchestrator", message: e.message, level: "error" }]); return null; }
    finally { setBusy(false); }
  };

  const validate = async () => { if (await stage(["validate"])) { setFlags((f) => ({ ...f, validated: true })); ui.toast("Systems checked"); } };
  const runSteady = async () => { const r = await stage(["traffic"]); if (r) { setResults(r.results); setFlags((f) => ({ ...f, steady: true })); } };
  const runBurst = async () => { const r = await stage(["traffic"]); if (r) { setResults(r.results); setFlags((f) => ({ ...f, burst: true })); } };
  const runScore = async () => { const r = await stage(["traffic", "score"], PHASE_AGENTS.score); if (r) { setResults(r.results); setFlags((f) => ({ ...f, scored: true })); } };
  const decide = async () => {
    setBusy(true);
    try {
      const r = await api<any>(`/api/runs${runId ? `?run_id=${runId}` : ""}`, { body: spec });
      setFinal(r); setResults(r.results); await play(r.events, PHASE_AGENTS.decide);
      setFlags((f) => ({ ...f, decided: true })); dash.reload();
    } catch (e: any) { ui.toast(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { if (step === 5 && flags.scored && !flags.decided && !busy) decide(); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const runExample = async () => {
    setBusy(true);
    setLogs([]);
    setStatus({});
    try {
      const r = await api<any>("/api/runs", { body: spec });
      setRunId(r.run.id);
      setFinal(r);
      setResults(r.results);
      setFlags({ validated: true, steady: true, burst: true, scored: true, decided: true });
      dash.reload();
      await play(r.events);
    } catch (e: any) { ui.toast(e.message); }
    finally { setBusy(false); }
  };

  const toggleT = (k: string) => {
    if (!cfg.targets.includes(k) && plan && cfg.targets.length >= plan.targets) { ui.toast(`This plan allows ${plan.targets} systems per check`); return; }
    set({ targets: cfg.targets.includes(k) ? cfg.targets.filter((x) => x !== k) : [...cfg.targets, k] });
  };
  const done = (i: number) => i < step && [true, flags.validated, flags.steady, flags.burst, flags.scored, flags.decided][i];
  const canNext = [true, cfg.targets.length > 0, flags.steady, flags.burst, flags.scored, true][step];
  const Nav = () => (
    <div className="row mt" style={{ justifyContent: "space-between" }}>
      {step > 0 ? <button className="btn" onClick={() => setStep(step - 1)}>← Back</button> : <span />}
      {step < 5 && <button className="btn pri" disabled={!canNext} onClick={() => setStep(step + 1)}>{step === 0 ? "Next: choose the systems →" : "Next →"}</button>}
    </div>
  );
  const R = results || [];

  return (
    <>
      <h1 className="pt">Run one example</h1>
      <p className="sub">One check, already filled in. The left box is the input. The right box is the output. It stays blank until you press the button. Numbers in this practice run are <Sim />.</p>
      <div className="stepper">{STEPS.map((s, i) => <div key={s} className={`${i === step ? "on" : ""} ${done(i) ? "done" : ""}`} onClick={() => setStep(i)}><span className="n">{done(i) ? "✓" : i + 1}</span>{s}</div>)}</div>
      <div className="jwrap">
        <div>
          {step === 0 && <div className="card">
            <h3>{g.name}</h3>
            <p>{g.question} Asked by {g.who}.</p>
            <div className="grid g2 mt">
              <div className="ucnote">
                <h4>Input — what you put in</h4>
                <ul className="clean">
                  <li><b>Questions:</b> {questions ? `${questions.rows.length} loaded from ${questions.file}` : "Not uploaded yet"}</li>
                  <li><b>Systems:</b> {names(cfg.targets)}{servers?.length ? ` — ${servers.map((s) => s.url).filter(Boolean).join(", ")}` : ""}</li>
                  <li><b>A good answer:</b> a score of {pct(cfg.q)} or better</li>
                  <li><b>Speed promise:</b> 95% of answers within {cfg.slo / 1000} seconds</li>
                  <li><b>Give up after:</b> {cfg.timeout / 1000} seconds with no answer</li>
                  <li><b>Normal day:</b> {cfg.base} questions per second, for {Math.round(cfg.duration / 60)} minutes</li>
                  <li><b>Busy hour:</b> {cfg.burstRps} questions per second, {cfg.bursts} rushes of {cfg.burstS} seconds</li>
                  <li><b>A system passes only if</b> at least {pct(cfg.minQ)} of answers are good, no more than {pct(cfg.maxTo)} are given up in the rush, it is back to normal within {cfg.maxRec} seconds, and 1,000 good on-time answers cost under ${cfg.maxCaor.toFixed(2)}</li>
                </ul>
              </div>
              <div className="ucnote">
                <h4>Output — what you get back</h4>
                {!final ? <ul className="clean">
                  <li>Pass or fail for each system</li>
                  <li>How many answers were good enough</li>
                  <li>How slow a typical answer was</li>
                  <li>How many questions were given up in the rush</li>
                  <li>What 1,000 good, on-time answers cost</li>
                  <li>One recommendation you can keep</li>
                </ul> : <>
                  <p style={{ marginTop: 0 }}>{plainVerdict(final, R)}</p>
                  {R.map((r) => {
                    const d = final.decisions.find((x: any) => x.target === r.name);
                    const pass = d?.decision === "PASS";
                    return <div key={r.key} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                      <b style={{ color: r.color }}>{r.name}</b> <Tag kind={pass ? "grn" : "red"}>{pass ? "Passes" : "Fails"}</Tag>
                      <div className="muted" style={{ fontSize: 12.5 }}>{pct(r.quality)} of answers were good. A slow answer on a normal day took {r.p95_steady.toFixed(1)} seconds. In the rush, {pct(r.timeout_burst)} were given up. Cost ${(r.caor_burst * 1000).toFixed(3)} per 1,000 good, on-time answers.</div>
                    </div>;
                  })}
                </>}
              </div>
            </div>
            <SourceIntake onQuestions={(file, rows) => setQuestions({ file, rows })} onServers={loadServers} onTraffic={loadTraffic} onRules={loadRules} />
            <h4 className="mt" style={{ marginBottom: 6 }}>What the application does with that input</h4>
            <ol className="clean">
              <li>Checks each system is up, and that all of them answer the same questions.</li>
              <li>Sends those questions at a steady pace. That is the normal day.</li>
              <li>Sends the same questions again, bunched into short rushes. That is the busy hour.</li>
              <li>Marks every answer, and adds up the cost of the ones that were both good and on time.</li>
              <li>Passes or fails each system against the rules in the input, and saves the record.</li>
            </ol>
            <div className="row mt">
              <button className="btn pri" disabled={busy} onClick={runExample}>{busy ? "Running the example…" : final ? "Run this example again" : "Run this one example"}</button>
              {final && <button className="btn" onClick={() => setStep(5)}>Open the full result</button>}
            </div>
            <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>{g.result}</p>
            <details className="tech"><summary>Choose a different question</summary>
              <div className="grid g2 mt">{D.usecases.map((x: any) => {
                const card = GUIDE[x.id];
                return <div key={x.id} className={`optcard ${cfg.uc === x.id ? "on" : ""}`} onClick={() => pickUC(x.id)}>
                  <h4>{card.name} <Tag kind={x.prio.toLowerCase()}>{card.when}</Tag></h4>
                  <p>{card.question}</p>
                </div>;
              })}</div>
            </details>
            <details className="tech"><summary>Change the input numbers</summary>
              <div className="grid g2 mt"><div>
                <Slider label="How good must an answer be to count?" hint="Below this score, the answer is treated as not good enough." min={0.5} max={0.99} step={0.01} value={cfg.q} fmt={pct} onChange={(v) => set({ q: v })} />
                <Slider label="Speed promise: 95% of answers within" hint="This is the deadline you are willing to tell the business." min={1000} max={10000} step={250} value={cfg.slo} fmt={(v) => `${v / 1000} s`} onChange={(v) => set({ slo: v })} />
                <Slider label="Give up waiting after" hint="Longer than the speed promise. Past this, the question is a failure." min={2000} max={20000} step={500} value={cfg.timeout} fmt={(v) => `${v / 1000} s`} onChange={(v) => set({ timeout: v })} />
              </div><div>
                <Slider label="To pass: share of good answers" min={0.8} max={0.99} step={0.005} value={cfg.minQ} fmt={pct} onChange={(v) => set({ minQ: v })} />
                <Slider label="To pass: busy-hour failures allowed" min={0.001} max={0.1} step={0.001} value={cfg.maxTo} fmt={pct} onChange={(v) => set({ maxTo: v })} />
                <Slider label="To pass: time to recover after a rush" min={10} max={300} step={5} value={cfg.maxRec} fmt={(v) => `${v} s`} onChange={(v) => set({ maxRec: v })} />
                <Slider label="To pass: cost of 1,000 good, on-time answers" min={0.1} max={5} step={0.1} value={cfg.maxCaor} fmt={(v) => `$${v.toFixed(1)}`} onChange={(v) => set({ maxCaor: v })} />
              </div></div>
            </details>
            <Nav /></div>}

          {step === 1 && <div className="card"><h3>Which systems should we test?</h3>
            <p className="muted">Tick every option in the comparison. The next action checks they are healthy and running the same model, so a faster server cannot win by giving worse answers.</p>
            <div className="grid g4 mt">{Object.entries(SIM).map(([k, p]: any) => <div key={k} className={`optcard ${cfg.targets.includes(k) ? "on" : ""}`} onClick={() => toggleT(k)} style={{ borderTop: `4px solid ${p.color}` }}><h4>{p.name}</h4><p>{ENGINE_PLAIN[k] || "A system under test."}<br />Practice capacity {p.cap} questions/second</p></div>)}</div>
            <div className="grid g3 mt"><div><label className="fl">Computer type, if you run it yourself</label><select className="f" style={{ width: "100%" }} value={cfg.gpu} onChange={(e) => set({ gpu: e.target.value })}>{GPUS.map((x) => <option key={x.id} value={x.id}>{x.name} · ${x.rate}/hour</option>)}</select></div>
              <div><Slider label="How many copies of the model" hint="More copies handle a bigger rush and cost more." min={1} max={4} step={1} value={cfg.replicas} onChange={(v) => set({ replicas: v })} /></div>
              <div><label className="fl">Fair comparison</label><Tag kind="grn">Same model · same settings</Tag><p className="muted" style={{ fontSize: 12, marginTop: 6 }}>Every system answers the same questions, so a faster one cannot win by being less careful.</p></div></div>
            <div className="row mt"><button className="btn dark" disabled={busy || !cfg.targets.length} onClick={validate}>Check these systems</button>{flags.validated && <span className="muted">{cfg.targets.length} system{cfg.targets.length === 1 ? "" : "s"} checked</span>}</div>
            <details className="tech"><summary>Show the technical request sent to the API</summary><pre className="code" style={{ maxHeight: 220 }}>{JSON.stringify(spec, null, 2)}</pre></details>
            <Nav /></div>}

          {step === 2 && <div className="card"><h3>What does a normal day look like?</h3>
            <p className="muted">The same questions go out at a steady pace. The warm-up is ignored. This calm line is what the busy hour will be compared with.</p>
            <div className="grid g3 mt"><Slider label="Questions per second on a normal day" hint="Evenly spaced. Not a rush." min={5} max={80} step={1} value={cfg.base} fmt={(v) => `${v}/s`} onChange={(v) => set({ base: v })} />
              <Slider label="How long to watch" hint="Long enough to see a stable pattern." min={300} max={900} step={30} value={cfg.duration} fmt={(v) => `${Math.round(v / 60)} min`} onChange={(v) => set({ duration: v })} />
              <div><label className="fl">If an answer is late</label><label className="row"><input type="checkbox" checked={cfg.retries} onChange={(e) => set({ retries: e.target.checked })} style={{ accentColor: "var(--teal)" }} /> Try again, up to twice</label><p className="hint">Retries can hide a slow system and they raise the cost.</p></div></div>
            <div className="row mt"><button className="btn pri" disabled={busy} onClick={runSteady}>▶ Watch a normal day</button></div>
            {flags.steady && R.length > 0 && <div className="mt">
              <p className="muted">Each line is how slow the typical slow answer was. A line above the dashed mark missed the speed promise.</p>
              <LineChart series={R.map((r) => ({ name: r.name, color: r.color, data: r.series_steady }))} ylabel="slow answers (seconds)" xunit="s" hlines={[{ v: cfg.slo / 1000, label: `promise ${cfg.slo / 1000}s` }]} />
              <table className="t mt"><tbody><tr><th>System</th><th>Typical slow answer</th><th>Gave up</th><th>Good answers/sec</th><th>Cost per 1,000 good answers</th></tr>
                {R.map((r) => <tr key={r.key}><td><b style={{ color: r.color }}>{r.name}</b></td><td>{r.p95_steady.toFixed(2)} s</td><td>{(r.timeout_steady * 100).toFixed(2)}%</td><td>{r.goodput_steady.toFixed(1)}</td><td>${(r.caor_steady * 1000).toFixed(3)}</td></tr>)}</tbody></table></div>}
            <Nav /></div>}

          {step === 3 && <div className="card"><h3>What happens when everyone asks at once?</h3>
            <p className="muted">Same questions, now bunched into short rushes. We watch how many fail, how long the queue takes to clear, and how fast things return to normal.</p>
            <div className="grid g2 mt"><Slider label="Questions per second during a rush" hint="This is the number the card set. Raise it to see where the system breaks." min={40} max={400} step={10} value={cfg.burstRps} fmt={(v) => `${v}/s`} onChange={(v) => set({ burstRps: v })} /><Slider label="How long each rush lasts" min={10} max={90} step={5} value={cfg.burstS} fmt={(v) => `${v} s`} onChange={(v) => set({ burstS: v })} />
              <Slider label="How many rushes" min={1} max={4} step={1} value={cfg.bursts} onChange={(v) => set({ bursts: v })} /><Slider label="Quiet time between rushes" min={60} max={240} step={10} value={cfg.gap} fmt={(v) => `${v} s`} onChange={(v) => set({ gap: v })} /></div>
            <div className="row mt"><button className="btn pri" disabled={busy || !flags.steady} onClick={runBurst}>⚡ Watch a busy hour</button>{!flags.steady && <span className="muted">Watch a normal day first, so there is a calm line to compare with.</span>}</div>
            {flags.burst && R.length > 0 && <div className="mt">
              <p className="muted">Shaded bands are the rushes. The purple line is the give-up time. A system that crosses it is failing questions.</p>
              <LineChart series={R.map((r) => ({ name: r.name, color: r.color, data: r.series_burst }))} ylabel="slow answers (seconds)" xunit="s" bands={R[0].bursts} hlines={[{ v: cfg.slo / 1000, label: "speed promise" }, { v: cfg.timeout / 1000, label: "give-up time", c: "#7c3aed" }]} ymax={Math.max((cfg.timeout / 1000) * 1.3, ...R.map((r) => r.p95_burst)) * 1.05} />
              <div className="mt" /><LineChart series={R.map((r) => ({ name: r.name, color: r.color, data: r.queue }))} ylabel="questions waiting" xunit="s" bands={R[0].bursts} h={180} />
              <table className="t mt"><tbody><tr><th>System</th><th>Typical slow answer</th><th>Slowest answers</th><th>Gave up</th><th>Extra tries</th><th>Back to normal</th><th>Queue cleared</th><th>Good answers/sec</th></tr>
                {R.map((r) => <tr key={r.key}><td><b style={{ color: r.color }}>{r.name}</b></td><td>{r.p95_burst.toFixed(2)} s</td><td>{r.p99_burst.toFixed(2)} s</td><td><Tag kind={r.timeout_burst > cfg.maxTo ? "red" : "grn"}>{(r.timeout_burst * 100).toFixed(2)}%</Tag></td><td>×{r.retry_amp.toFixed(2)}</td><td>{r.recovery_s} s</td><td>{r.drain_s} s</td><td>{r.goodput_burst.toFixed(1)}</td></tr>)}</tbody></table></div>}
            <Nav /></div>}

          {step === 4 && <div className="card"><h3>How good were the answers, and what did they cost?</h3>
            <p className="muted">Every answer is marked against your quality bar. If this is an assistant that uses tools, each task is repeated five times so a lucky success does not count. Cost is the price of 1,000 answers that were both good and on time.</p>
            <div className="row mt"><button className="btn pri" disabled={busy || !flags.burst} onClick={runScore}>Score every system</button>{!flags.burst && <span className="muted">Watch a busy hour first.</span>}</div>
            {flags.scored && R.length > 0 && <div className="mt">
              <div className={`grid g${Math.min(4, R.length)}`}>{R.map((r) => <div key={r.key} className="card" style={{ textAlign: "center", borderTop: `4px solid ${r.color}` }}><b>{r.name}</b><div style={{ marginTop: 6, display: "flex", justifyContent: "center" }}><Donut pct={r.quality} color={r.color} label="good answers" /></div><div className="muted" style={{ fontSize: 11.5 }}>Agreement with people {r.judge_agreement.toFixed(2)} {r.judge_agreement < 0.7 && <Tag kind="amb">a person should review these</Tag>}</div></div>)}</div>
              <div className="grid g2 mt"><BarChart left={90} items={R.map((r) => ({ label: r.name, v: r.caor_burst * 1000, color: r.color, text: `$${(r.caor_burst * 1000).toFixed(3)} / 1k good` }))} /><BarChart left={90} items={R.map((r) => ({ label: r.name, v: r.goodput_burst, color: r.color, text: `${r.goodput_burst.toFixed(1)} good/s` }))} /></div>
              <h4 className="mt">If this is an assistant: did it stay reliable across 5 repeats?</h4>
              <table className="t"><tbody><tr><th>System</th><th>Right tool</th><th>Form filled correctly</th><th>Remembered the chat</th><th>Finished the task</th><th>Succeeded every repeat</th></tr>{R.map((r) => <tr key={r.key}><td><b style={{ color: r.color }}>{r.name}</b></td>{["tool", "schema", "ctx", "comp", "passk"].map((k) => <td key={k}>{(r.agent[k] * 100).toFixed(1)}%</td>)}</tr>)}</tbody></table></div>}
            <Nav /></div>}

          {step === 5 && <div className="card"><h3>Should you go ahead?</h3>
            <p className="muted">A system passes only when it meets every rule from step 1. The pack you download is the record of why.</p>
            {!flags.scored ? <p className="muted">Score the systems first.</p> : !final ? <p className="muted">Applying your rules and sealing the evidence…</p> : <>
              <div className={`verdict ${final.run.pass_count ? "pass" : "fail"} mt`}>{final.run.pass_count ? "✓ A system meets every rule" : "✗ No system meets every rule"}</div>
              <p className="mt" style={{ fontSize: 14.5 }}>{plainVerdict(final, R)}</p>
              <div className={`grid g${Math.min(4, final.decisions.length)} mt`}>{final.decisions.map((g: any, i: number) => <div key={g.target} className="card" style={{ borderTop: `4px solid ${R[i]?.color}` }}>
                <div className="row" style={{ justifyContent: "space-between" }}><b>{g.target}</b><Tag kind={g.decision === "PASS" ? "grn" : "red"}>{g.decision === "PASS" ? "Meets the rules" : "Misses a rule"}</Tag></div>
                <table style={{ width: "100%", fontSize: 11.8, marginTop: 6, borderCollapse: "collapse" }}><tbody>{g.checks.map((c: any) => <tr key={c.metric}><td style={{ padding: "3px 0" }}>{c.pass ? "✅" : "❌"} {CHECK_PLAIN[c.metric] || c.metric.replace(/_/g, " ")}</td><td className="right muted" style={{ whiteSpace: "nowrap" }}>{c.value} {c.op} {c.threshold}</td></tr>)}</tbody></table></div>)}</div>
              <div className="row mt"><button className="btn pri" onClick={() => download(`pravia_evidence_${final.run.id}.json`, JSON.stringify(final.pack, null, 2))}>⇩ Download the evidence</button>
                <button className="btn" onClick={() => nav("/app/runs")}>Open saved checks</button>
                <button className="btn" onClick={() => { reset(); setStep(0); }}>↻ Start another check</button></div>
              <div className="callout amb mt">These figures are a practice run. Connect a real system when you want a measurement you can stand behind.</div></>}
            <Nav /></div>}
        </div>
        <div>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="row" style={{ justifyContent: "space-between" }}><h3 style={{ margin: 0 }}>Who works this check</h3><span className="muted" style={{ fontSize: 12 }}>{runId || "not started"}</span></div>
            <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>Each row is a job. It lights up when that part of the check is running.</p>
            <div className="mt">{u.agents.map((id: string) => { const a = agentById(id); const st = status[id] || "idle"; return <div key={id} className="agentrow"><span className={`dot ${st}`} /><span><HIcon s={a.icon} /> {JOB[id] || a.name}</span><span className="muted" style={{ marginLeft: "auto", fontSize: 11 }}>{st === "idle" ? "waiting" : st === "run" ? "working" : "done"}</span></div>; })}</div>
          </div>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}><b style={{ fontSize: 13 }}>What they are doing</b><button className="btn sm" onClick={() => setLogs([])}>Clear</button></div>
          <Console logs={logs} />
        </div>
      </div>
    </>
  );
}

const CHECK_PLAIN: Record<string, string> = {
  quality_pass_rate: "Good answers",
  timeout_rate_burst: "Gave up during the rush",
  recovery_s: "Back to normal",
  caor_usd_per_1k_burst: "Cost per 1,000 good answers",
  e2e_s_p95_steady: "Speed on a normal day",
};

function plainVerdict(final: any, results: any[]) {
  const passed = (final.decisions as any[]).filter((d) => d.decision === "PASS").map((d) => d.target);
  if (!passed.length) return "None of these systems met every rule. You can add copies of the model, wait longer before giving up, or loosen a rule, then run the check again.";
  const best = results.filter((r) => passed.includes(r.name)).sort((a, b) => a.caor_burst - b.caor_burst)[0];
  if (!best) return final.run.recommendation;
  const price = (best.caor_burst * 1000).toFixed(3);
  return passed.length === 1
    ? `${best.name} is the only system that meets every rule. One thousand answers that were both good and on time cost about $${price}.`
    : `${best.name} meets every rule, and it is the cheapest of the ones that pass. One thousand answers that were both good and on time cost about $${price}.`;
}

const HIcon = ({ s }: { s: string }) => <span dangerouslySetInnerHTML={{ __html: s }} />;

function Console({ logs }: { logs: Ev[] }) {
  const cls = (l: string) => (l === "ok" ? "ok" : l === "warn" ? "wr" : l === "error" ? "er" : "");
  return (
    <div className="console" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
      {logs.length ? logs.map((l, i) => <div key={i} className="ln"><span className="ts">{new Date(l.ts).toLocaleTimeString()}</span> <span className="ag">[{l.agent}]</span> <span className={cls(l.level)}>{l.message}</span></div>)
        : <span className="ts">Nothing is running yet. Pick a question, then use the button on each step.</span>}
    </div>
  );
}
