import { useRef, useState } from "react";
import { Tag } from "../../components/ui";
import { SAMPLE_QUESTIONS, SAMPLE_RULES, SAMPLE_SERVERS, SAMPLE_TRAFFIC, parseQuestions, parseRules, parseServers, parseTraffic, type QuestionRow, type RulesResult, type ServerRow, type TrafficPatch } from "../../lib/intake";

type CardStatus = { file: string; detail: string };

export function SourceIntake({ onQuestions, onServers, onTraffic, onRules }: {
  onQuestions: (file: string, rows: QuestionRow[]) => void;
  onServers: (file: string, rows: ServerRow[]) => void;
  onTraffic: (file: string, patch: TrafficPatch) => void;
  onRules: (file: string, result: RulesResult) => void;
}) {
  const [status, setStatus] = useState<Record<string, CardStatus | undefined>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const finish = (id: string, file: string, work: () => string) => {
    try {
      const detail = work();
      setStatus((s) => ({ ...s, [id]: { file, detail } }));
      setErrors((s) => ({ ...s, [id]: "" }));
    } catch (e: any) {
      setErrors((s) => ({ ...s, [id]: e.message || "Could not read this file." }));
    }
  };

  const take = (id: string, file: File, work: (text: string, name: string) => string) => {
    const reader = new FileReader();
    reader.onload = () => finish(id, file.name, () => work(String(reader.result || ""), file.name));
    reader.readAsText(file);
  };

  const noteRules = (name: string, result: RulesResult) => {
    onRules(name, result);
    setStatus((s) => ({
      ...s,
      rules: { file: name, detail: "Rules loaded into the input box." },
      ...(result.servers.length ? { servers: { file: name, detail: result.servers.map((r) => r.url || r.label).join(" · ") } } : {}),
      ...(result.patch.base != null || result.patch.burstRps != null ? { traffic: { file: name, detail: "Calm rate and peak rate taken from this file." } } : {}),
    }));
  };

  return (
    <>
      <h4 className="mt" style={{ marginBottom: 6 }}>Upload from each source</h4>
      <p className="muted">Each card is one place the input comes from. Upload a file from that system, or load the sample to see the shape. What you load replaces the practice values in the input box.</p>
      <div className="grid g2 mt">
        <UploadCard title="Question bank" from="Support tickets, a labelled FAQ, or an assistant script" accept=".jsonl,.json,.txt" status={status.questions} error={errors.questions}
          hint="One question per line, with the answer it must contain. An assistant script lists the turns and the tools."
          onFile={(f) => take("questions", f, (text, name) => { const rows = parseQuestions(text); onQuestions(name, rows); return `${rows.length} question${rows.length === 1 ? "" : "s"}. First: “${clip(rows[0].ask)}”`; })}
          onSample={() => finish("questions", "sample-questions.jsonl", () => { const rows = parseQuestions(SAMPLE_QUESTIONS); onQuestions("sample-questions.jsonl", rows); return `${rows.length} questions. First: “${clip(rows[0].ask)}”`; })} />
        <UploadCard title="Servers" from="vLLM, SGLang, Ollama, TensorRT-LLM, LMDeploy, Modular MAX, or a paid API" accept=".json" status={status.servers} error={errors.servers}
          hint="The address, the model name, and the computer. One registration, or a list of them."
          onFile={(f) => take("servers", f, (text, name) => { const rows = parseServers(text); onServers(name, rows); return rows.map((r) => r.url || r.label).join(" · "); })}
          onSample={() => finish("servers", "sample-servers.json", () => { const rows = parseServers(SAMPLE_SERVERS); onServers("sample-servers.json", rows); return rows.map((r) => `${r.label} · ${r.url}`).join(" · "); })} />
        <UploadCard title="Traffic" from="Your API gateway or request logs" accept=".csv,.json,.txt" status={status.traffic} error={errors.traffic}
          hint="A CSV of requests per minute, or a JSON file with the calm rate and the peak rate."
          onFile={(f) => take("traffic", f, (text, name) => { const patch = parseTraffic(text, name); onTraffic(name, patch); return trafficLine(patch); })}
          onSample={() => finish("traffic", "sample-gateway.csv", () => { const patch = parseTraffic(SAMPLE_TRAFFIC, "sample-gateway.csv"); onTraffic("sample-gateway.csv", patch); return trafficLine(patch); })} />
        <UploadCard title="Rules and price" from="The promise agreed with the business, and the GPU or API price" accept=".yaml,.yml,.json" status={status.rules} error={errors.rules}
          hint="A run file fills the rules. It can also fill the servers and the traffic."
          onFile={(f) => take("rules", f, (text, name) => { noteRules(name, parseRules(text)); return "Rules loaded into the input box."; })}
          onSample={() => finish("rules", "sample-run.yaml", () => { noteRules("sample-run.yaml", parseRules(SAMPLE_RULES)); return "Rules, servers, and traffic loaded from the sample run file."; })} />
      </div>
    </>
  );
}

function clip(s: string) { return s.length > 80 ? `${s.slice(0, 80)}…` : s; }

function trafficLine(p: TrafficPatch): string {
  const bits = [];
  if (p.base != null) bits.push(`calm ${p.base}/s`);
  if (p.burstRps != null) bits.push(`peak ${p.burstRps}/s`);
  if (p.duration != null) bits.push(`${Math.round(p.duration / 60)} min`);
  return bits.join(" · ") || p.note;
}

function UploadCard({ title, from, accept, hint, status, error, onFile, onSample }: {
  title: string; from: string; accept: string; hint: string; status?: CardStatus; error?: string;
  onFile: (file: File) => void; onSample: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={`srcard ${status ? "on" : ""}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
        <h4 style={{ margin: 0 }}>{title}</h4>
        <Tag kind={status ? "grn" : "gry"}>{status ? "Loaded" : "Not uploaded"}</Tag>
      </div>
      <p className="muted" style={{ fontSize: 12.5, margin: "4px 0 0" }}>{from}</p>
      <p className="hint" style={{ marginTop: 6 }}>{hint}</p>
      <div className="row" style={{ marginTop: 8, flexWrap: "wrap" }}>
        <button className="btn sm pri" type="button" onClick={() => ref.current?.click()}>Upload a file</button>
        <button className="btn sm" type="button" onClick={onSample}>Use the sample</button>
        <input ref={ref} type="file" accept={accept} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </div>
      {status && <p style={{ fontSize: 12.5, margin: "8px 0 0" }}><b>{status.file}.</b> {status.detail}</p>}
      {error && <p style={{ color: "var(--red)", fontSize: 12.5, margin: "8px 0 0" }}>{error}</p>}
    </div>
  );
}
