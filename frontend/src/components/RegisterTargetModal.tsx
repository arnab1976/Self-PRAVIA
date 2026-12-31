import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ADAPTERS, endpointHost, hostKind, type ConnectWhere } from "./ConnectApplication";
import { Tag, useUI } from "./ui";
import { api } from "../lib/api";
import { JURISDICTIONS, jurisdictionById, MIN_REGULATORY_WEIGHT, SECTORS } from "../lib/regulations";
import { CATS, opOf, typeById, TYPES, unitTxt } from "../lib/targets";

type NatureOption = {
  id: string;
  label: string;
  type_id: string;
  hint: string;
  examples: string;
};

const NATURE_OPTIONS: NatureOption[] = [
  { id: "chatbot", label: "Conversational AI Chatbot", type_id: "A1", hint: "Multi-turn chat assistant for users, customers, patients, or employees.", examples: "Support bot, IT/HR helpdesk, clinical Q&A assistant" },
  { id: "rag_qa", label: "Knowledge Q&A / RAG", type_id: "A2", hint: "Answers grounded strictly in a document set, policy library, or SOP corpus.", examples: "Policy Q&A, compliance search assistant, enterprise RAG" },
  { id: "single_agent", label: "Single Autonomous Agent", type_id: "A3", hint: "One AI agent that plans steps and calls external tools or APIs to finish a task.", examples: "Recruitment screener, booking agent, ticket resolver" },
  { id: "multi_agent", label: "Multi-Agent System / Agent Mesh", type_id: "A4", hint: "Multiple specialist agents handing off work to each other to complete complex flows.", examples: "Solace Agent Mesh, orchestrated triage/routing agents" },
  { id: "workflow", label: "AI Workflow Automation", type_id: "A5", hint: "Fixed multi-step process pipeline where selected stages invoke AI models.", examples: "Claims routing workflow, automated approval pipeline" },
  { id: "copilot", label: "In-App AI Copilot", type_id: "A6", hint: "Embedded assistant suggesting next actions or drafts for a human to accept or reject.", examples: "Cross-sell co-pilot, sales/ops/coding assistant" },
  { id: "document_ai", label: "Document Data Extractor", type_id: "A7", hint: "Pulls structured fields and tables out of PDFs, forms, invoices, or ID documents.", examples: "Invoice parser, KYC/claims document extractor" },
  { id: "vision", label: "Computer Vision / Safety Monitor", type_id: "A8", hint: "Analyzes images or video streams for detection, inspection, or safety monitoring.", examples: "Safety vision monitor, quality defect camera" },
  { id: "voice", label: "Voice AI / Call Assistant", type_id: "A9", hint: "Spoken voice bot whose primary input and output is live speech/audio.", examples: "Voice call assistant, phone triage IVR" },
  { id: "inference_engine", label: "Inference Engine / Model Runtime", type_id: "B10", hint: "Serving software running LLM weights locally or in a cluster.", examples: "vLLM, SGLang, Ollama, TensorRT-LLM" },
  { id: "retrieval_search", label: "Retrieval & Vector Search", type_id: "B16", hint: "Embeddings and search service returning ranked passages without generation.", examples: "ChromaDB, OpenSearch, hybrid reranker" },
  { id: "gateway_router", label: "AI Gateway / Model Router", type_id: "B17", hint: "Gateway routing requests across models/providers with fallback and policy checks.", examples: "Sovereign Model Gateway, LiteLLM proxy" },
  { id: "guardrail", label: "Safety Guardrail / Policy Filter", type_id: "B18", hint: "Filter that blocks or masks harmful, toxic, or PII content before/after models.", examples: "Safety guardrail, PII redaction gateway" },
  { id: "agent_tool", label: "Agent Tool / MCP Integration", type_id: "B19", hint: "API endpoint or MCP tool invoked by autonomous agents.", examples: "CRM lookup MCP tool, payment/booking API" },
  { id: "predictive_ml", label: "Traditional ML (Scoring / Recommender / Forecast)", type_id: "C20", hint: "Non-generative ML model outputting risk scores, rankings, or forecasts.", examples: "Fraud scoring, product recommender, demand forecast" },
  { id: "infrastructure", label: "Infrastructure / Deployment / Hardware", type_id: "D23", hint: "Evaluating hardware choice, capacity sizing, hosting, or runtime tuning.", examples: "GPU hardware benchmark, capacity sizing plan" },
  { id: "people_review", label: "Human / AI Review Team", type_id: "E27", hint: "Measures how reliably human reviewers catch wrong or unsafe AI outputs.", examples: "Clinical review team, QA sign-off reviewers" },
  { id: "other", label: "Other (describe your application)", type_id: "A1", hint: "Not listed above? Describe its nature below and use LLM Synthesize to auto-classify the PRAVIA category and evaluation cards.", examples: "Hybrid domain agent, custom multimodal pipeline" },
];

function natureFromTypeId(typeId?: string): string {
  if (!typeId) return "chatbot";
  const match = NATURE_OPTIONS.find((n) => n.type_id === typeId);
  if (match) return match.id;
  if (typeId.startsWith("B")) return "inference_engine";
  if (typeId.startsWith("C")) return "predictive_ml";
  if (typeId.startsWith("D")) return "infrastructure";
  return "other";
}

export default function RegisterTargetModal({
  initialType,
  onDone,
  onContinue,
}: {
  initialType?: string;
  onDone?: () => void;
  onContinue?: (target: any) => void;
}) {
  const ui = useUI();
  const nav = useNavigate();

  const [name, setName] = useState("");
  const [nature, setNature] = useState(() => natureFromTypeId(initialType));
  const [customNature, setCustomNature] = useState("");
  const [jurisdiction, setJurisdiction] = useState("GLOBAL");
  const [sector, setSector] = useState("general");
  const [typeId, setTypeId] = useState(initialType || "A1");
  const [manualType, setManualType] = useState(!!initialType);
  const [description, setDescription] = useState("");
  const [where, setWhere] = useState<ConnectWhere>("localhost");
  const [endpoint, setEndpoint] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [adminLoginEmail, setAdminLoginEmail] = useState("");
  const [adminLoginPassword, setAdminLoginPassword] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [adapter, setAdapter] = useState("");
  const [modelName, setModelName] = useState("default");
  const [version, setVersion] = useState("1.0");
  const [owner, setOwner] = useState("");
  const [testPackText, setTestPackText] = useState("");
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [paramPacks, setParamPacks] = useState<string[]>([]);
  const [cardWeights, setCardWeights] = useState<Record<string, string>>({});
  const [generated, setGenerated] = useState<any>(null);
  const [cardsStale, setCardsStale] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [synthNote, setSynthNote] = useState("");
  const [synthBusy, setSynthBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [savedTarget, setSavedTarget] = useState<any>(null);
  const [connResult, setConnResult] = useState<{ ok: boolean; status: string; message?: string } | null>(null);

  const selectedNature = NATURE_OPTIONS.find((n) => n.id === nature) || NATURE_OPTIONS[0];
  const jMeta = jurisdictionById(jurisdiction);
  const tt = typeById(typeId) || typeById("A1");
  const people = tt?.conn === "people";

  const markDirty = () => {
    if (generated) setCardsStale(true);
    setErr("");
  };

  // Determine which mandatory inputs are still missing.
  const missingMandatory: string[] = [];
  if (name.trim().length < 2) missingMandatory.push("Name of the application");
  if (nature === "other" && !customNature.trim()) missingMandatory.push("Nature details (Other)");
  if (description.trim().length < 10) missingMandatory.push("Description of the application");
  if (!people) {
    const ep = endpoint.trim();
    if (!ep) missingMandatory.push("Connection endpoint");
    else if (!/^https?:\/\//i.test(ep)) missingMandatory.push("Valid http(s) endpoint");
    else if (where === "localhost" && hostKind(ep) !== "localhost") missingMandatory.push("Localhost URL");
    else if (where === "production" && hostKind(ep) === "localhost") missingMandatory.push("Production URL");
  }
  const mandatoryReady = missingMandatory.length === 0;

  const activeCards: any[] = (generated?.cards || []).filter((c: any) => c.required || paramPacks.includes(c.id));
  const weightStats = (() => {
    if (!activeCards.length) return { total: 0, regPct: 0, opPct: 0, hasReg: false, hasNonReg: false, floorViolated: false };
    let total = 0;
    let regSum = 0;
    let hasReg = false;
    let hasNonReg = false;
    for (const c of activeCards) {
      const v = Math.max(0, Number(cardWeights[c.id] ?? c.weight_pct ?? 0) || 0);
      total += v;
      if (c.is_regulatory) { hasReg = true; regSum += v; }
      else { hasNonReg = true; }
    }
    const regPct = total > 0 ? Math.round((regSum / total) * 1000) / 10 : 0;
    const opPct = Math.round((100 - regPct) * 10) / 10;
    const floorViolated = hasReg && hasNonReg && regPct + 0.05 < MIN_REGULATORY_WEIGHT;
    return { total: Math.round(total * 10) / 10, regPct, opPct, hasReg, hasNonReg, floorViolated };
  })();

  const handleNatureChange = (nextNature: string) => {
    setNature(nextNature);
    const opt = NATURE_OPTIONS.find((n) => n.id === nextNature);
    if (opt && nextNature !== "other") {
      setTypeId(opt.type_id);
      setManualType(false);
      setOverrides({});
    } else if (nextNature === "other") {
      setManualType(false);
    }
    markDirty();
  };

  const handleSynthesize = async () => {
    if (!name.trim() && !description.trim() && !customNature.trim()) {
      setErr("Enter an application name or brief notes first so PRAVIA can synthesize the description.");
      return;
    }
    setErr("");
    setSynthBusy(true);
    try {
      const res = await api<any>("/api/targets/synthesize", {
        body: {
          name: name.trim(),
          nature,
          custom_nature: customNature.trim(),
          description: description.trim(),
          endpoint: endpoint.trim(),
          jurisdiction,
          sector,
        },
      });
      if (res.description) setDescription(res.description);
      if (res.type_id && !manualType) setTypeId(res.type_id);
      if (generated) setCardsStale(true);
      setSynthNote(`Description synthesized for ${res.jurisdiction_name || jMeta.name} (${res.type_id} ${res.type_name}). Complete any remaining mandatory fields, then click "Generate PRAVIA Evaluation Cards".`);
      ui.toast(res.source === "llm" ? "Description synthesized with LLM" : "Description synthesized");
    } catch (e: any) {
      setErr(e.message || "Could not synthesize description");
    } finally {
      setSynthBusy(false);
    }
  };

  const handleGenerateCards = async () => {
    if (!mandatoryReady) {
      setErr(`Please fill all mandatory fields first: ${missingMandatory.join(", ")}`);
      return;
    }
    setErr("");
    setGenBusy(true);
    try {
      const res = await api<any>("/api/targets/generate-cards", {
        body: {
          name: name.trim(),
          nature,
          custom_nature: customNature.trim(),
          description: description.trim(),
          endpoint: people ? "" : endpoint.trim(),
          type_id: manualType ? typeId : undefined,
          jurisdiction,
          sector,
        },
      });
      setGenerated(res);
      setCardsStale(false);
      if (res.type_id) setTypeId(res.type_id);
      setParamPacks(res.recommended_packs || ["core"]);
      const initWeights: Record<string, string> = {};
      for (const c of res.cards || []) initWeights[c.id] = String(c.weight_pct ?? 0);
      setCardWeights(initWeights);
      ui.toast(`Generated ${res.card_count} ${res.jurisdiction_name} evaluation card(s)`);
    } catch (e: any) {
      setErr(e.message || "Could not generate PRAVIA evaluation cards");
    } finally {
      setGenBusy(false);
    }
  };

  const parsedCustomWeights = (): Record<string, number> => {
    if (!activeCards.length) return {};
    const out: Record<string, number> = {};
    for (const c of activeCards) {
      const num = Number(cardWeights[c.id]);
      if (!Number.isNaN(num) && num >= 0) out[c.id] = num;
    }
    return out;
  };

  const validate = () => {
    if (!mandatoryReady) return `Complete all mandatory inputs: ${missingMandatory.join(", ")}`;
    if (weightStats.floorViolated) {
      return `Regulatory cards must carry at least ${MIN_REGULATORY_WEIGHT}% of total weight (currently ${weightStats.regPct}%).`;
    }
    return "";
  };

  const saveTarget = async (packsOverride?: string[], resolvedTypeId?: string) => {
    let test_pack: any[] = [];
    if (testPackText.trim()) {
      try { test_pack = JSON.parse(testPackText); } catch { throw new Error("Test pack must be valid JSON"); }
    }
    const finalType = resolvedTypeId || typeId;
    const cleanPacks = packsOverride?.length ? packsOverride : (paramPacks.length ? paramPacks : ["core"]);
    const weightsPayload = generated ? parsedCustomWeights() : {};

    const payload: any = {
      name: name.trim(),
      type_id: finalType,
      version: version.trim() || "1.0",
      endpoint: people ? "" : endpoint.trim(),
      owner: owner.trim(),
      description: description.trim(),
      environment: where === "production" ? "Production" : "Staging",
      jurisdiction,
      sector,
      card_weights: weightsPayload,
      overrides,
      adapter: adapter || undefined,
      model_name: modelName.trim() || "default",
      param_packs: cleanPacks,
      test_pack,
    };
    if (apiKey.trim()) payload.api_key = apiKey.trim();
    if (loginEmail.trim() && loginPassword) {
      payload.login_email = loginEmail.trim();
      payload.login_password = loginPassword;
    }
    if (adminLoginEmail.trim() && adminLoginPassword) {
      payload.admin_login_email = adminLoginEmail.trim();
      payload.admin_login_password = adminLoginPassword;
    }

    if (savedTarget?.id) {
      const { type_id: _skipType, ...patchBody } = payload;
      const updated = await api<any>(`/api/targets/${savedTarget.id}`, { method: "PATCH", body: patchBody });
      setSavedTarget(updated);
      return updated;
    }
    const created = await api<any>("/api/targets", { body: payload });
    setSavedTarget(created);
    return created;
  };

  const handleConnect = async () => {
    const problem = validate();
    if (problem) { setErr(problem); return; }
    setErr("");
    setBusy(true);
    try {
      const saved = await saveTarget();
      const probe = await api<any>(`/api/targets/${saved.id}/test-connection`, { method: "POST" });
      const latest = probe.target || saved;
      setSavedTarget(latest);
      if (latest.endpoint) setEndpoint(latest.endpoint);
      if (latest.adapter) setAdapter(latest.adapter);
      setConnResult({ ok: !!probe.ok, status: probe.status, message: probe.error || probe.warning || probe.notice });
      ui.toast(probe.ok ? (probe.notice || probe.warning || `Connected to ${latest.endpoint || latest.name}`) : (probe.error || "Endpoint unreachable"));
      onDone?.();
    } catch (e: any) {
      setErr(e.message || "Connection failed");
    } finally {
      setBusy(false);
    }
  };

  const handleContinue = async () => {
    const problem = validate();
    if (problem) { setErr(problem); return; }
    if (!generated || cardsStale) {
      setErr('Click "Generate PRAVIA Evaluation Cards" first to review the cards and weightage for your inputs.');
      return;
    }
    setErr("");
    setBusy(true);
    try {
      const saved = await saveTarget(paramPacks, generated.type_id || typeId);
      onDone?.();
      ui.closeModal();
      if (onContinue) {
        onContinue(saved);
      } else {
        nav(`/app/certify/${saved.id}?step=profile`);
      }
    } catch (e: any) {
      setErr(e.message || "Could not save target");
    } finally {
      setBusy(false);
    }
  };

  const toggleCard = (card: any) => {
    if (card.required) return;
    setParamPacks((prev) => (prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]));
  };

  const addOptionalCard = (card: any) => {
    setParamPacks((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    setCardWeights((prev) => ({ ...prev, [card.id]: String(card.is_regulatory ? 15 : 10) }));
    setGenerated((prev: any) => {
      if (!prev) return prev;
      return {
        ...prev,
        cards: [...(prev.cards || []), card],
        optional_cards: (prev.optional_cards || []).filter((c: any) => c.id !== card.id),
        card_count: (prev.cards || []).length + 1,
      };
    });
  };

  const host = endpointHost(endpoint);

  return (
    <div className="connect-dlg">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <h3 style={{ margin: 0 }}>Register New Target</h3>
        <div className="row" style={{ gap: 4 }}>
          <Tag kind="p1">{jMeta.short}</Tag>
          {generated?.category_label && <Tag kind="gry">{generated.type_id} · {generated.category_label}</Tag>}
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 0, marginBottom: 14 }}>
        Fill in the mandatory application details (<span style={{ color: "var(--red)" }}>*</span>) and select your regulatory jurisdiction, then click <b>Generate PRAVIA Evaluation Cards</b>.
      </p>

      {/* 1. Name of the application */}
      <div className="field">
        <label className="fl">Name of the application <span style={{ color: "var(--red)" }}>*</span></label>
        <input
          className="f"
          name="pravia-reg-name"
          autoComplete="off"
          autoFocus
          value={name}
          onChange={(e) => { setName(e.target.value); markDirty(); }}
          placeholder="e.g. PRISM Assistant, Solace Order Mesh, Claims Extractor"
        />
      </div>

      {/* 2. Country / Regulatory Jurisdiction & Industry Sector */}
      <div className="grid g2">
        <div className="field">
          <label className="fl">Country / Regulatory jurisdiction <span style={{ color: "var(--red)" }}>*</span></label>
          <select className="f" value={jurisdiction} onChange={(e) => { setJurisdiction(e.target.value); markDirty(); }}>
            {JURISDICTIONS.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
          <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
            <b>Standards:</b> {jMeta.frameworks.join(" · ")}
          </div>
        </div>
        <div className="field">
          <label className="fl">Industry sector (optional)</label>
          <select className="f" value={sector} onChange={(e) => { setSector(e.target.value); markDirty(); }}>
            {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
            Adds sector compliance overlays (e.g. HIPAA, RBI FREE-AI, DORA).
          </div>
        </div>
      </div>

      {/* 3. Nature of the application with hints including Other */}
      <div className="field">
        <label className="fl">Nature of the application <span style={{ color: "var(--red)" }}>*</span></label>
        <select className="f" value={nature} onChange={(e) => handleNatureChange(e.target.value)}>
          {NATURE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>{opt.label}</option>
          ))}
        </select>
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
          <b>Hint:</b> {selectedNature.hint} <span style={{ opacity: 0.85 }}>Examples: {selectedNature.examples}.</span>
        </div>
      </div>

      {nature === "other" && (
        <div className="field">
          <label className="fl">Specify nature of the application <span style={{ color: "var(--red)" }}>*</span></label>
          <input
            className="f"
            value={customNature}
            onChange={(e) => { setCustomNature(e.target.value); markDirty(); }}
            placeholder="e.g. Multi-agent clinical router with RAG search and safety guardrails"
          />
        </div>
      )}

      {/* 4. Description of the application with LLM synthesization */}
      <div className="field">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <label className="fl" style={{ margin: 0 }}>Description of the application <span style={{ color: "var(--red)" }}>*</span></label>
          <button
            type="button"
            className="btn sm"
            disabled={synthBusy || busy}
            onClick={handleSynthesize}
            style={{ borderColor: "var(--teal)", color: "var(--teal)" }}
          >
            {synthBusy ? "Synthesizing…" : "✨ Synthesize with LLM"}
          </button>
        </div>
        <textarea
          className="f"
          rows={3}
          value={description}
          onChange={(e) => { setDescription(e.target.value); markDirty(); }}
          placeholder="Describe what this application does, its users, knowledge sources, compliance/privacy requirements, or traffic expectations — or click 'Synthesize with LLM'."
        />
        {synthNote && <div className="muted" style={{ fontSize: 12, marginTop: 4, color: "var(--teal)" }}>{synthNote}</div>}
      </div>

      {/* 5. Connection endpoint along with Localhost & Production */}
      {people ? (
        <div className="callout" style={{ marginBottom: 12 }}>
          This target is a human / AI review team (E27). PRAVIA evaluates uploaded review outcomes rather than calling an HTTP endpoint.
        </div>
      ) : (
        <>
          <div className="grid g2" style={{ marginBottom: 10 }}>
            <div className={`optcard ${where === "localhost" ? "on" : ""}`} onClick={() => { setWhere("localhost"); markDirty(); }}>
              <h4>Localhost</h4>
              <p>Application running on this machine</p>
            </div>
            <div className={`optcard ${where === "production" ? "on" : ""}`} onClick={() => { setWhere("production"); markDirty(); }}>
              <h4>Production</h4>
              <p>Application running on a hosted or production URL</p>
            </div>
          </div>

          <div className="field">
            <label className="fl">Connection endpoint <span style={{ color: "var(--red)" }}>*</span></label>
            <input
              className="f"
              name="pravia-reg-endpoint"
              autoComplete="off"
              value={endpoint}
              onChange={(e) => {
                const v = e.target.value;
                setEndpoint(v);
                if (v.trim()) setWhere(hostKind(v));
                setConnResult(null);
                markDirty();
              }}
              placeholder={where === "localhost" ? "http://localhost:5177/ or http://127.0.0.1:8000/v1" : "https://api.company.com/v1"}
            />
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              {endpoint.trim()
                ? <>{where === "localhost" ? "Localhost" : "Production"}{host ? ` · ${host}` : ""}</>
                : where === "localhost"
                  ? "Local UI or API URLs (e.g. http://localhost:5177/) are accepted; PRAVIA discovers the application API automatically."
                  : "Enter the hosted HTTPS endpoint URL for your application."}
            </div>
          </div>

          {/* 6. Endpoint authorization (optional right now) */}
          <details className="connect-more" style={{ marginBottom: 10 }}>
            <summary>Endpoint authorization (optional)</summary>
            <p className="muted" style={{ fontSize: 12, margin: "6px 0 10px" }}>
              Optional right now. Leave blank if your endpoint does not require login or uses a paired evaluation route. Passwords are used once to obtain tokens and are never stored.
            </p>
            <div className="grid g2">
              <div className="field">
                <label className="fl">Chat login email (optional)</label>
                <input className="f" autoComplete="off" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="Test user or admin email" />
              </div>
              <div className="field">
                <label className="fl">Chat login password (optional)</label>
                <input className="f" type="password" autoComplete="new-password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Used once for token exchange" />
              </div>
            </div>
            <div className="grid g2">
              <div className="field">
                <label className="fl">Admin login email (optional)</label>
                <input className="f" autoComplete="off" value={adminLoginEmail} onChange={(e) => setAdminLoginEmail(e.target.value)} placeholder="Application admin email" />
              </div>
              <div className="field">
                <label className="fl">Admin login password (optional)</label>
                <input className="f" type="password" autoComplete="new-password" value={adminLoginPassword} onChange={(e) => setAdminLoginPassword(e.target.value)} placeholder="Used once for admin token" />
              </div>
            </div>
          </details>

          {/* 7. API key / access token (optional if you enter the application login) */}
          <div className="field">
            <label className="fl">API key / access token (optional if you enter the application login)</label>
            <input
              className="f"
              type="password"
              name="pravia-reg-apikey"
              autoComplete="new-password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Optional — paste a bearer token or API key"
            />
          </div>
        </>
      )}

      {/* 8. Optional settings */}
      <details className="connect-more" style={{ marginBottom: 12 }}>
        <summary>Optional settings</summary>
        <div className="field" style={{ marginTop: 10 }}>
          <label className="fl">PRAVIA target type override (auto-selected from nature & description)</label>
          <select className="f" value={typeId} onChange={(e) => { setTypeId(e.target.value); setManualType(true); setOverrides({}); markDirty(); }}>
            {CATS.map((c) => (
              <optgroup key={c.id} label={`${c.id} · ${c.name}`}>
                {TYPES.filter((x) => x.cat === c.id).map((x) => (
                  <option key={x.id} value={x.id}>{x.id} {x.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        {!people && (
          <div className="grid g2">
            <div className="field">
              <label className="fl">Adapter (optional)</label>
              <select className="f" value={adapter} onChange={(e) => setAdapter(e.target.value)}>
                <option value="">Default for {tt?.conn || "this application type"}</option>
                {ADAPTERS.map((a) => <option key={a.v} value={a.v}>{a.l}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="fl">Model / deployment (optional)</label>
              <input className="f" value={modelName} onChange={(e) => setModelName(e.target.value)} placeholder="default" />
            </div>
          </div>
        )}
        <div className="grid g2">
          <div className="field"><label className="fl">Version (optional)</label><input className="f" value={version} onChange={(e) => setVersion(e.target.value)} /></div>
          <div className="field"><label className="fl">Owner email (optional)</label><input className="f" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="owner@company.com" /></div>
        </div>
        <div className="field">
          <label className="fl">Test pack JSON (optional, synthetic or de-identified only)</label>
          <textarea className="f" rows={2} value={testPackText} onChange={(e) => setTestPackText(e.target.value)} placeholder='[{"id":"1","input":{"messages":[{"role":"user","content":"..."}]}}]' />
        </div>
        {tt?.params?.length > 0 && (
          <details className="connect-more">
            <summary>Pass rules overrides (optional)</summary>
            <table className="t" style={{ marginTop: 8 }}>
              <tbody>
                <tr><th>Parameter</th><th>Default rule</th><th style={{ width: 120 }}>Your rule</th></tr>
                {tt.params.map((p: any) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{opOf(p)} {p.threshold}{unitTxt(p)}</td>
                    <td>
                      <input
                        className="f"
                        style={{ width: 100 }}
                        type="number"
                        placeholder={String(p.threshold)}
                        value={overrides[p.id] ?? ""}
                        onChange={(e) => {
                          const next = { ...overrides };
                          if (e.target.value === "") delete next[p.id];
                          else next[p.id] = +e.target.value;
                          setOverrides(next);
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </details>

      {/* 9. Generate PRAVIA Evaluation Cards section */}
      <div className="card" style={{ padding: 14, marginBottom: 12, background: "#fafbfd" }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div>
            <b style={{ fontSize: 13.5 }}>Global &amp; Regulatory PRAVIA Evaluation Cards</b>
            <div className="muted" style={{ fontSize: 12 }}>
              {mandatoryReady
                ? (generated && !cardsStale
                  ? generated.rationale
                  : `All mandatory inputs ready (${jMeta.name}). Click to generate weighted regulatory evaluation cards.`)
                : `Complete mandatory fields to unlock: ${missingMandatory.join(" · ")}`}
            </div>
          </div>
          <button
            type="button"
            className="btn pri"
            disabled={!mandatoryReady || genBusy || busy}
            onClick={handleGenerateCards}
          >
            {genBusy ? "Generating…" : generated ? "Regenerate PRAVIA Evaluation Cards" : "Generate PRAVIA Evaluation Cards"}
          </button>
        </div>

        {generated && cardsStale && (
          <div className="callout amb" style={{ marginTop: 10, padding: "8px 12px", fontSize: 12 }}>
            Inputs changed since cards were last generated. Click <b>Regenerate PRAVIA Evaluation Cards</b> to refresh them.
          </div>
        )}

        {generated?.cards?.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span className="muted" style={{ fontSize: 12 }}>
                <b>{activeCards.length} active card(s)</b> · Regulatory weight:{" "}
                <b style={{ color: weightStats.floorViolated ? "var(--red)" : "var(--green)" }}>{weightStats.regPct}%</b>
                {weightStats.hasReg && weightStats.hasNonReg ? ` (floor ≥ ${MIN_REGULATORY_WEIGHT}%)` : ""} · Operational: <b>{weightStats.opPct}%</b>
              </span>
              <span className="muted" style={{ fontSize: 11.5 }}>Weights auto-normalize to 100%</span>
            </div>
            {weightStats.floorViolated && (
              <div className="callout amb" style={{ marginBottom: 8, padding: "8px 12px", fontSize: 12, color: "var(--red)" }}>
                Regulatory cards must stay at least <b>{MIN_REGULATORY_WEIGHT}%</b> of total weight (currently {weightStats.regPct}%). Increase regulatory card weights before continuing.
              </div>
            )}
            <div className="grid g2">
              {generated.cards.map((p: any) => {
                const on = !!p.required || paramPacks.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`optcard ${on ? "on" : ""}`}
                    onClick={() => toggleCard(p)}
                  >
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                      <Tag kind={p.is_regulatory ? "red" : "p1"}>{p.is_regulatory ? "REGULATORY" : "GLOBAL STD"}</Tag>
                      <div className="row" style={{ gap: 4, alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
                        {on && (
                          <label style={{ fontSize: 11, color: "var(--muted)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                            Wt
                            <input
                              className="f"
                              type="number"
                              min={1}
                              max={100}
                              step={1}
                              style={{ width: 54, padding: "2px 5px", fontSize: 11.5 }}
                              value={cardWeights[p.id] ?? p.weight_pct ?? ""}
                              onChange={(e) => setCardWeights((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            />%
                          </label>
                        )}
                        {!!(p.params || []).length && <Tag kind={on ? "p2" : "gry"}>{p.params.length}p</Tag>}
                      </div>
                    </div>
                    <h4>{p.name}{p.required ? " · required" : p.recommended ? " · recommended" : ""}</h4>
                    {!!(p.standards || []).length && (
                      <div style={{ margin: "4px 0" }}>
                        {p.standards.map((s: string) => <Tag key={s} kind="p3">{s}</Tag>)}
                      </div>
                    )}
                    <p>{p.summary}</p>
                    {!!(p.params || []).length && (
                      <p style={{ marginTop: 6, fontSize: 11.5 }}>{p.params.map((x: any) => x.name).join(" · ")}</p>
                    )}
                  </div>
                );
              })}
            </div>
            {generated.optional_cards?.length > 0 && (
              <details className="connect-more" style={{ marginTop: 10 }}>
                <summary>Add more optional evaluation cards ({generated.optional_cards.length} available)</summary>
                <div className="grid g2" style={{ marginTop: 8 }}>
                  {generated.optional_cards.map((c: any) => (
                    <div key={c.id} className="optcard" onClick={() => addOptionalCard(c)}>
                      <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
                        <Tag kind={c.is_regulatory ? "red" : "p1"}>{c.is_regulatory ? "REGULATORY" : "GLOBAL STD"}</Tag>
                      </div>
                      <h4>+ {c.name}</h4>
                      <p>{c.summary}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>

      {connResult && (
        <div className={`callout ${connResult.ok ? "" : "amb"}`} style={{ margin: "10px 0" }}>
          <b>{connResult.ok ? "Connected" : "Not connected"}</b> · {connResult.ok ? (people ? name.trim() : endpoint.trim()) : connResult.status}
          {connResult.message ? ` · ${connResult.message}` : ""}
        </div>
      )}
      {err && <div style={{ color: "var(--red)", fontSize: 12.5, marginBottom: 8 }}>{err}</div>}

      {/* 10. Cancel, Connect, Continue buttons */}
      <div className="row" style={{ justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
        <button className="btn" type="button" onClick={ui.closeModal}>Cancel</button>
        <button className="btn" type="button" disabled={!mandatoryReady || busy || synthBusy || genBusy} onClick={handleConnect}>
          {busy ? "Connecting…" : "Connect"}
        </button>
        <button className="btn pri" type="button" disabled={!mandatoryReady || !generated || cardsStale || weightStats.floorViolated || busy || synthBusy || genBusy} onClick={handleContinue}>
          Continue →
        </button>
      </div>
    </div>
  );
}
