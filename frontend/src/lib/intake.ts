/** Read the files a user uploads from each source system. */

export type QuestionRow = { id: string; ask: string; must: string };
export type ServerRow = { key: string; label: string; url: string; model: string; gpu?: string; replicas?: number };
export type TrafficPatch = { base?: number; duration?: number; burstRps?: number; burstS?: number; bursts?: number; gap?: number; note: string };
export type RulesResult = { patch: Record<string, unknown>; servers: ServerRow[]; dataset?: string };

export const ENGINES = ["vllm", "sglang", "ollama", "cloud", "trtllm", "lmdeploy", "max"] as const;

export const SAMPLE_QUESTIONS = [
  '{"id":"faq-0142","input":{"messages":[{"role":"user","content":"My order #A-55120 shows delayed. When will it arrive?"}]},"expected":{"must_include":["3 business days"]}}',
  '{"id":"faq-0143","input":{"messages":[{"role":"user","content":"Can I change the delivery address for order #B-10021?"}]},"expected":{"must_include":["address"]}}',
  '{"id":"faq-0144","input":{"messages":[{"role":"user","content":"How do I return a damaged blender bought last week?"}]},"expected":{"must_include":["return"]}}',
].join("\n");

export const SAMPLE_SERVERS = JSON.stringify([
  { name: "qwen-vllm", engine: "vllm", url: "http://gpu1:8000/v1", model: { id: "Qwen/Qwen2.5-14B-Instruct" }, hardware: { gpu: "L40S", replicas: 1 } },
  { name: "qwen-sglang", engine: "sglang", url: "http://gpu1:30000/v1", model: { id: "Qwen/Qwen2.5-14B-Instruct" }, hardware: { gpu: "L40S", replicas: 1 } },
], null, 2);

export const SAMPLE_TRAFFIC = ["minute,requests", ...Array.from({ length: 9 }, (_, i) => `${i},1200`), "9,7200"].join("\n");

export const SAMPLE_RULES = `use_case: UC-01
quality:
  pass_threshold_Q: 0.8
latency_slo: { ttft_ms_p95: 800, e2e_ms_p95: 4000, client_timeout_ms: 8000 }
load:
  steady: { rate_rps: 20, duration_s: 540 }
  burst: { base_rps: 20, burst_rps: 120, burst_s: 30, bursts: 3, gap_s: 120 }
  client_retry: { max_retries: 2, backoff: exponential }
targets:
  - { key: vllm, adapter: openai_compat, url: "http://gpu1:8000/v1", model: "Qwen/Qwen2.5-14B-Instruct" }
  - { key: sglang, adapter: openai_compat, url: "http://gpu1:30000/v1", model: "Qwen/Qwen2.5-14B-Instruct" }
gates: { min_quality_pass_rate: 0.92, max_timeout_rate: 0.01, max_recovery_s: 60, max_caor_usd_per_1k: 2.0 }
gpu_profile: l40s
replicas: 1
`;

function coerce(raw: string): string | number | boolean {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function parseInline(src: string): Record<string, string | number | boolean> {
  const body = src.trim().replace(/^\{/, "").replace(/\}$/, "");
  const parts = body.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const out: Record<string, string | number | boolean> = {};
  for (const part of parts) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = coerce(part.slice(idx + 1));
  }
  return out;
}

/** Enough YAML for a run file: nested keys, inline objects, and lists of inline objects. */
export function parseSimpleYaml(src: string): any {
  const items = src.split(/\r?\n/).map((raw) => ({ indent: raw.search(/\S/), text: raw.trim() })).filter((l) => l.text && !l.text.startsWith("#"));
  let i = 0;
  function block(minIndent: number): any {
    const obj: Record<string, any> = {};
    const arr: any[] = [];
    let asList = false;
    while (i < items.length) {
      const line = items[i];
      if (line.indent < minIndent) break;
      if (line.text.startsWith("- ")) {
        asList = true;
        i += 1;
        const rest = line.text.slice(2).trim();
        arr.push(rest.startsWith("{") ? parseInline(rest) : coerce(rest));
        continue;
      }
      if (line.indent > minIndent) break;
      const colon = line.text.indexOf(":");
      if (colon < 0) throw new Error(`Cannot read "${line.text}"`);
      const key = line.text.slice(0, colon).trim();
      const rest = line.text.slice(colon + 1).trim();
      i += 1;
      if (!rest) {
        const next = items[i];
        obj[key] = block(next ? next.indent : minIndent + 2);
      } else obj[key] = rest.startsWith("{") ? parseInline(rest) : coerce(rest);
    }
    return asList ? arr : obj;
  }
  return block(0);
}

function askOf(row: any): string {
  const messages = row?.input?.messages || row?.messages;
  if (Array.isArray(messages)) {
    const user = [...messages].reverse().find((m) => m?.content);
    if (user?.content) return String(user.content);
  }
  if (typeof row?.user === "string") return row.user;
  if (typeof row?.question === "string") return row.question;
  if (typeof row?.input === "string") return row.input;
  return "";
}

export function parseQuestions(text: string): QuestionRow[] {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("This file is empty.");
  if (trimmed.startsWith("{") && trimmed.includes('"turns"')) {
    const data = JSON.parse(trimmed);
    const turns = Array.isArray(data.turns) ? data.turns : [];
    if (!turns.length) throw new Error("This assistant script has no turns.");
    return turns.map((t: any, n: number) => ({ id: `${data.id || "scenario"}-${n + 1}`, ask: askOf(t), must: t.expect_tool ? `Call ${t.expect_tool}` : "" }));
  }
  const rows = trimmed.startsWith("[")
    ? JSON.parse(trimmed)
    : trimmed.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l));
  if (!Array.isArray(rows) || !rows.length) throw new Error("No questions in this file.");
  return rows.map((row, n) => ({
    id: String(row.id ?? n + 1),
    ask: askOf(row) || `Question ${n + 1}`,
    must: Array.isArray(row?.expected?.must_include) ? row.expected.must_include.join(", ") : "",
  }));
}

function engineKey(raw: any): string {
  const blob = String(raw.engine || raw.key || raw.name || "").toLowerCase();
  const hit = ENGINES.find((k) => blob.includes(k));
  if (hit) return hit;
  if (blob.includes("tensor") || blob.includes("trt")) return "trtllm";
  if (blob.includes("litellm") || blob.includes("openai")) return "cloud";
  throw new Error(`Unrecognised server "${raw.engine || raw.key || raw.name || "unknown"}". Use vLLM, SGLang, Ollama, TensorRT-LLM, LMDeploy, Modular MAX, or a cloud API.`);
}

function gpuId(label: unknown): string | undefined {
  const s = String(label || "").toLowerCase();
  if (s.includes("h100")) return "h100";
  if (s.includes("a10")) return "a10g";
  if (s.includes("l40")) return "l40s";
  if (s.includes("l4")) return "l4";
  if (["l4", "a10g", "l40s", "h100"].includes(s)) return s;
  return undefined;
}

function serverFrom(raw: any): ServerRow {
  const model = typeof raw.model === "string" ? raw.model : raw.model?.id || "";
  return {
    key: engineKey(raw),
    label: String(raw.name || raw.key || raw.engine),
    url: String(raw.url || ""),
    model: String(model),
    gpu: gpuId(raw.hardware?.gpu || raw.gpu),
    replicas: raw.hardware?.replicas ?? raw.replicas,
  };
}

export function parseServers(text: string): ServerRow[] {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : Array.isArray(data.targets) ? data.targets : [data];
  if (!list.length) throw new Error("No servers in this file.");
  return list.map(serverFrom);
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function parseTraffic(text: string, filename: string): TrafficPatch {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("This file is empty.");
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const data = JSON.parse(trimmed);
    if (Array.isArray(data)) return fromCounts(data.map((r) => Number(r.requests ?? r.count ?? r.rps)), filename, Boolean(data[0]?.rps != null && data[0]?.requests == null));
    const steady = data.load?.steady || {};
    const burst = data.load?.burst || {};
    return {
      base: num(data.steady_rps ?? data.base_rps ?? data.rate_rps ?? steady.rate_rps),
      duration: num(data.duration_s ?? steady.duration_s),
      burstRps: num(data.burst_rps ?? burst.burst_rps),
      burstS: num(data.burst_s ?? burst.burst_s),
      bursts: num(data.bursts ?? burst.bursts),
      gap: num(data.gap_s ?? burst.gap_s),
      note: filename,
    };
  }
  const lines = trimmed.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const header = lines[0].split(",").map((s) => s.trim().toLowerCase());
  const records = lines.slice(1).map((line) => {
    const cols = line.split(",");
    const rec: Record<string, string> = {};
    header.forEach((h, n) => { rec[h] = (cols[n] || "").trim(); });
    return rec;
  });
  if (header.includes("metric") && header.includes("value")) {
    const map: Record<string, number> = {};
    records.forEach((r) => { map[r.metric] = Number(r.value); });
    return { base: map.steady_rps, duration: map.duration_s, burstRps: map.burst_rps, burstS: map.burst_s, bursts: map.bursts, gap: map.gap_s, note: filename };
  }
  const countKey = ["requests", "count", "rps"].find((k) => header.includes(k));
  if (!countKey) throw new Error("Use JSON, or a CSV with a requests column (one row per minute) or metric,value rows.");
  return fromCounts(records.map((r) => Number(r[countKey])), filename, countKey === "rps");
}

function fromCounts(counts: number[], filename: string, alreadyPerSecond: boolean): TrafficPatch {
  const clean = counts.filter((n) => !Number.isNaN(n));
  if (!clean.length) throw new Error("No request counts in this file.");
  const div = alreadyPerSecond ? 1 : 60;
  return {
    base: Math.round(median(clean) / div),
    burstRps: Math.round(Math.max(...clean) / div),
    duration: alreadyPerSecond ? undefined : clean.length * 60,
    note: `${clean.length} rows from ${filename}`,
  };
}

function num(v: unknown): number | undefined {
  if (v == null || v === "") return undefined;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
}

export function parseRules(text: string): RulesResult {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("This file is empty.");
  const data = trimmed.startsWith("{") ? JSON.parse(trimmed) : parseSimpleYaml(trimmed);
  const patch: Record<string, unknown> = {};
  if (typeof data.use_case === "string") patch.uc = data.use_case;
  if (data.quality?.pass_threshold_Q != null) patch.q = Number(data.quality.pass_threshold_Q);
  if (data.latency_slo?.e2e_ms_p95 != null) patch.slo = Number(data.latency_slo.e2e_ms_p95);
  if (data.latency_slo?.client_timeout_ms != null) patch.timeout = Number(data.latency_slo.client_timeout_ms);
  const steady = data.load?.steady || {};
  const burst = data.load?.burst || {};
  if (steady.rate_rps != null) patch.base = Number(steady.rate_rps);
  if (steady.duration_s != null) patch.duration = Number(steady.duration_s);
  if (burst.burst_rps != null) patch.burstRps = Number(burst.burst_rps);
  if (burst.burst_s != null) patch.burstS = Number(burst.burst_s);
  if (burst.bursts != null) patch.bursts = Number(burst.bursts);
  if (burst.gap_s != null) patch.gap = Number(burst.gap_s);
  if (data.load?.client_retry?.max_retries != null) patch.retries = Number(data.load.client_retry.max_retries) > 0;
  const gates = data.gates || {};
  if (gates.min_quality_pass_rate != null) patch.minQ = Number(gates.min_quality_pass_rate);
  if (gates.max_timeout_rate != null) patch.maxTo = Number(gates.max_timeout_rate);
  if (gates.max_recovery_s != null) patch.maxRec = Number(gates.max_recovery_s);
  if (gates.max_caor_usd_per_1k != null) patch.maxCaor = Number(gates.max_caor_usd_per_1k);
  if (data.gpu_profile) patch.gpu = String(data.gpu_profile);
  if (data.replicas != null) patch.replicas = Number(data.replicas);
  const servers = Array.isArray(data.targets) ? data.targets.map(serverFrom) : [];
  if (servers.length) patch.targets = [...new Set(servers.map((s) => s.key))];
  return { patch, servers, dataset: typeof data.dataset === "string" ? data.dataset : undefined };
}
