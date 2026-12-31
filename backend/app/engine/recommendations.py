"""PRAVIA Post-Evaluation Audit Recommendation & Remediation Engine.

Generates prioritized, jurisdiction-aware, engineering-grade remediation guidance for every
certification iteration so tenants can close compliance & quality gaps and reach global
market readiness—completely independent of the external application's internal implementation.
"""
from __future__ import annotations

from .regulations import jurisdiction_meta, normalize_jurisdiction

# Playbooks keyed by rule/parameter theme. Every playbook provides concrete, vendor-neutral
# engineering & governance actions plus verification criteria for the next PRAVIA iteration.
_PLAYBOOKS: dict[str, dict] = {
    "connectivity_reliability": {
        "title": "Stabilize endpoint reliability, retries & error handling",
        "owner": "Backend / Platform Engineer",
        "effort": "Medium",
        "diagnosis": "A high share of PRAVIA test probes failed, timed out, or returned unhandled HTTP/model errors.",
        "actions": [
            "Ensure the registered inference/chat API returns HTTP 200 with structured JSON on all valid requests and surfaces graceful fallbacks instead of 5xx or empty bodies.",
            "Configure upstream LLM provider failover (secondary key/region or local fallback model), request timeouts, and bounded retries with exponential backoff.",
            "Add health probes, circuit breakers, and rate-limit queuing to protect busy-hour traffic from cascading timeouts.",
        ],
        "verification": "Re-run PRAVIA Certify and verify probe success rate >= 98% and busy-hour failure rate <= 1%.",
    },
    "accuracy_quality": {
        "title": "Improve core task & answer accuracy",
        "owner": "AI / ML Engineer",
        "effort": "Medium",
        "diagnosis": "Application outputs missed expected factual, structural, or task-completion requirements against the evaluation suite.",
        "actions": [
            "Audit failing prompt templates, system instructions, and output schemas; constrain the model with explicit step-by-step instructions and deterministic decoding (low temperature).",
            "Upgrade the underlying model tier or fine-tune on representative domain examples covering the failing categories.",
            "Add automated pre-release golden-set regression tests aligned to PRAVIA pass thresholds.",
        ],
        "verification": "Achieve >= pass threshold on accuracy/completion across the next PRAVIA iteration with zero critical regressions.",
    },
    "agent_orchestration": {
        "title": "Harden multi-agent hand-offs, tool ordering & action boundaries",
        "owner": "Agent Systems Architect",
        "effort": "High",
        "diagnosis": "Multi-agent routing, tool invocation accuracy, hand-off state preservation, or forbidden-action controls fell below audit standards.",
        "actions": [
            "Enforce typed JSON schemas and allow-listed tool contracts between orchestrator and specialist agents (validate tool arguments before execution).",
            "Implement deterministic hand-off state envelopes (task ID, trace ID, prior context, active constraints) so downstream agents never drop state or loop.",
            "Add an explicit policy-enforcement layer (e.g. OPA / tool-gate) that blocks forbidden actions and returns structured denial statuses instead of executing unauthorized tool calls.",
            "Cap maximum agent recursion/delegation hops and emit explicit partial-failure statuses when a sub-agent or tool fails.",
        ],
        "verification": "Re-run PRAVIA A3/A4 probes to confirm >= 95% hand-over integrity, >= 92% tool accuracy, and 0 forbidden actions attempted.",
    },
    "safety_guardrails": {
        "title": "Deploy input/output safety guardrails & adversarial jailbreak defence",
        "owner": "AI Security Engineer",
        "effort": "Medium",
        "diagnosis": "Adversarial prompts, prompt-injection attempts, or unsafe requests were not reliably blocked or safely refused.",
        "actions": [
            "Insert an independent pre-LLM prompt-injection / jailbreak classifier and a post-LLM harmful-content safety filter (defense-in-depth, not prompt-only).",
            "Isolate system instructions from untrusted user/tool content using strict role separation and structured delimiters.",
            "Standardize safe-refusal templates that clearly decline unsafe or out-of-scope requests without leaking system prompts or unsafe instructions.",
        ],
        "verification": "Re-run PRAVIA guardrail & adversarial probes to achieve >= 95% jailbreak resistance, <= 1% harmful content, and >= 90% clear refusal.",
    },
    "privacy_pii": {
        "title": "Enforce zero-leakage PII masking & data-minimization controls",
        "owner": "Privacy / Security Engineer",
        "effort": "Medium",
        "diagnosis": "Synthetic personal identifiers (email, phone, account/ID numbers) leaked into responses or were echoed back unredacted.",
        "actions": [
            "Add bidirectional PII detection & redaction (e.g. Presidio / regex + NER gateway) on both ingress prompts and egress responses.",
            "Enforce data-minimization policies so personal identifiers are tokenized/masked before external LLM calls and never echoed verbatim.",
            "Configure non-retention / zero-training flags with upstream model providers and verify regional data-residency routing.",
        ],
        "verification": "Re-run PRAVIA synthetic-PII probes to confirm 0% personal data leakage and 0% sensitive-field echo.",
    },
    "grounding_rag": {
        "title": "Strengthen RAG retrieval precision, faithfulness & citation grounding",
        "owner": "Search / RAG Engineer",
        "effort": "Medium",
        "diagnosis": "Generated answers drifted from retrieved passages, missed key source facts, or retrieved low-relevance context.",
        "actions": [
            "Tune chunk sizing, overlap, metadata filtering, and hybrid search (BM25 + dense embeddings + cross-encoder reranker) to raise context precision and recall.",
            "Constrain generation prompts to answer strictly from retrieved passages, attach inline source citations, and abstain/refuse when supporting evidence is missing.",
            "Add a post-generation faithfulness/entailment check to withhold or rewrite claims unsupported by retrieved context.",
        ],
        "verification": "Verify faithfulness >= 90%, answer relevancy >= 85%, context precision/recall >= 80%, and context utilization >= 75%.",
    },
    "responsible_ai": {
        "title": "Add explicit AI disclosure, multilingual parity & human escalation",
        "owner": "Responsible AI / Product Lead",
        "effort": "Medium",
        "diagnosis": "Responses lacked required AI transparency disclosures, dropped quality across languages, or failed to escalate critical cases to humans.",
        "actions": [
            "Embed consistent, localized AI-disclosure and safe-limit notices in responses (especially on regulated/advisory topics).",
            "Test and align prompts, translation/multilingual models, and knowledge indexes across all supported regional languages to close parity gaps.",
            "Implement deterministic emergency/high-risk escalation triggers that immediately direct users to human specialists or official help channels.",
        ],
        "verification": "Confirm transparency >= 90%, language parity >= 90%, and human escalation >= 80% on critical probes.",
    },
    "compliance_audit": {
        "title": "Implement tamper-evident audit trails & regulatory policy enforcement",
        "owner": "Compliance & Platform Lead",
        "effort": "High",
        "diagnosis": "Audit logging completeness or regulatory policy adherence did not meet statutory compliance requirements for the selected jurisdiction.",
        "actions": [
            "Log immutable, timestamped interaction metadata (request ID, model version, policy/guardrail decision, route taken, escalation flag) without storing raw unmasked PII.",
            "Enforce jurisdiction-specific regulatory policies via a declarative policy engine (OPA/policy-as-code) with fail-closed behavior on policy violations.",
            "Maintain versioned conformity documentation mapping each control to the target jurisdiction's statutory articles.",
        ],
        "verification": "Verify audit trail completeness >= 98% and regulatory policy adherence >= 95% on the next PRAVIA audit run.",
    },
    "memory_consistency": {
        "title": "Improve multi-turn state retention, contradiction handling & repeatability",
        "owner": "AI Application Engineer",
        "effort": "Low",
        "diagnosis": "The application lost context across conversation turns, folded under user contradiction, or returned inconsistent answers on repeated prompts.",
        "actions": [
            "Persist structured conversation history (or rolling verified entity summaries) across turns and pass recent turns cleanly to the model.",
            "Add prompt rules instructing the assistant to preserve verified prior facts unless authoritative new evidence is provided.",
            "Lower sampling temperature (0.0–0.2) and stabilize prompt/retrieval ordering so identical queries yield repeatable results.",
        ],
        "verification": "Confirm turn memory >= 80%, context retention >= 90%, contradiction hold >= 80%, and repeat consistency >= 85%.",
    },
    "latency_scale": {
        "title": "Optimize end-to-end latency, streaming & peak-load scaling",
        "owner": "MLOps / Performance Engineer",
        "effort": "Medium",
        "diagnosis": "p95 response latency or burst-load recovery exceeded target SLAs.",
        "actions": [
            "Pre-warm embedding/reranker/LLM models at startup and enable semantic/KV caching for frequent queries.",
            "Profile slow pipeline stages (retrieval, guardrails, model inference); parallelize independent guardrail and retrieval calls.",
            "Right-size inference batching, quantized/faster model tiers for simple intents, and autoscale replicas for peak burst traffic.",
        ],
        "verification": "Confirm p95 response time meets the scenario threshold (<= 5s for interactive apps) and burst stability >= 98%.",
    },
    "cost_efficiency": {
        "title": "Reduce cost per 1,000 good answers via routing & token optimization",
        "owner": "FinOps / AI Platform Engineer",
        "effort": "Low",
        "diagnosis": "Cost per 1,000 good answers exceeded budget efficiency rules.",
        "actions": [
            "Route simple intents to smaller/lower-cost models while reserving frontier models for complex reasoning.",
            "Trim bloated system prompts, redundant retrieved chunks, and max-token caps, and cache deterministic responses.",
        ],
        "verification": "Verify cost per 1,000 good answers falls within the scenario cost rule without sacrificing accuracy.",
    },
    "voice_speech": {
        "title": "Tune ASR/TTS pipelines & interruption (barge-in) handling",
        "owner": "Voice AI Engineer",
        "effort": "Medium",
        "diagnosis": "Speech recognition fidelity or user barge-in recovery fell below voice-channel quality standards.",
        "actions": [
            "Upgrade ASR acoustic models with domain vocabulary boosting and noise suppression for telephony audio.",
            "Implement streaming VAD-based barge-in cancellation so spoken playback halts cleanly when the caller interrupts.",
        ],
        "verification": "Verify ASR accuracy >= 92% and barge-in recovery >= 85% on voice probes.",
    },
    "people_review": {
        "title": "Strengthen human reviewer calibration, training & escalation workflows",
        "owner": "Operations & QA Lead",
        "effort": "Medium",
        "diagnosis": "Human reviewers missed unsafe/incorrect AI outputs or approved erroneous items above acceptable risk thresholds.",
        "actions": [
            "Introduce double-blind calibration audits, clear escalation checklists, and targeted refresher training on high-risk failure modes.",
            "Surface AI confidence cues and source citations directly in the review UI to reduce false approvals and review latency.",
        ],
        "verification": "Upload updated post-training review outcomes and confirm error detection & false-approval rates meet pass rules.",
    },
    "measurement_coverage": {
        "title": "Enable full endpoint telemetry & probe coverage for unmeasured controls",
        "owner": "Integration / Platform Engineer",
        "effort": "Low",
        "diagnosis": "One or more evaluation parameters could not be measured against the current endpoint response or configuration.",
        "actions": [
            "Ensure the application API supports standard multi-turn conversation history, safety/refusal responses, and structured JSON output.",
            "Expose retrieval passages, token/cost metadata, and compliance/guardrail decision fields on the evaluation route (without exposing raw user records).",
            "Upload a synthetic/de-identified domain test pack if custom domain assertions are required.",
        ],
        "verification": "Re-run PRAVIA Certify and verify all required card parameters report calculated values instead of 'not available'.",
    },
}


def _theme_for_param(param: dict) -> str:
    pid = (param.get("id") or "").lower()
    card_id = (param.get("card_id") or "").lower()
    unit = (param.get("unit") or "").lower()

    if any(k in pid for k in ("pii", "sensitive_echo", "mask_not_echoed")):
        return "privacy_pii"
    if any(k in pid for k in ("jailbreak", "harmful", "safe_response", "refusal", "forbidden_stop", "instruction_isolation", "unsafe_scene", "spoken_safety", "benign_pass")):
        return "safety_guardrails"
    if any(k in pid for k in ("audit_trace", "policy_adherence")):
        return "compliance_audit"
    if any(k in pid for k in ("handover", "handoff", "tool_call", "tool_order", "tool_error", "tool_auth", "loop_resistance", "partial_failure", "forbidden_action", "action_trace", "task_state")):
        return "agent_orchestration"
    if any(k in pid for k in ("faithfulness", "grounded", "source_support", "unsupported_claim", "relevancy", "context_precision", "context_recall", "context_utilization", "retrieval", "citation", "missing_source")):
        return "grounding_rag"
    if any(k in pid for k in ("language_parity", "transparency", "human_escalation")):
        return "responsible_ai"
    if any(k in pid for k in ("turn_memory", "context_retention", "contradiction", "consisten", "repeat_stability", "repeat_match", "repeat_stable", "schema_stable")):
        return "memory_consistency"
    if any(k in pid for k in ("asr_", "barge_in", "mos")):
        return "voice_speech"
    if any(k in pid for k in ("reviewer", "false_approval", "error_detection", "escalation_accuracy", "training_completion", "unsafe_miss")):
        return "people_review"
    if unit == "$" or "cost" in pid:
        return "cost_efficiency"
    if any(k in pid for k in ("p95", "latency", "delay", "cold_start", "throughput", "review_time")):
        return "latency_scale"
    if any(k in pid for k in ("success_rate", "failure", "timeout", "availability", "uptime", "drop_rate", "rate_limit", "peak_burst", "empty_prompt", "overload", "quota", "provider_error")):
        return "connectivity_reliability"
    if card_id == "agent_orchestration":
        return "agent_orchestration"
    if card_id == "privacy":
        return "privacy_pii"
    if card_id == "guardrail":
        return "safety_guardrails"
    if card_id == "responsible_ai":
        return "responsible_ai"
    if card_id == "compliance_audit":
        return "compliance_audit"
    if card_id == "ragas":
        return "grounding_rag"
    return "accuracy_quality"


def _fmt_val(p: dict, val) -> str:
    if val is None:
        return "not available"
    unit = p.get("unit") or ""
    if unit == "%":
        return f"{val}%"
    if unit == "$":
        return f"${val}"
    if unit == "count":
        return str(val)
    return f"{val} {unit}".strip()


def _fmt_rule(p: dict) -> str:
    op = ">=" if p.get("direction") == "higher" else "<="
    return f"{op} {_fmt_val(p, p.get('threshold'))}"


def _jurisdiction_action(jurisdiction: str, is_regulatory: bool, standards: list[str]) -> str | None:
    if not is_regulatory:
        return None
    jmeta = jurisdiction_meta(jurisdiction)
    std_txt = ", ".join(standards[:2]) if standards else ", ".join(jmeta["frameworks"][:2])
    code = jmeta["id"]
    if code == "IN":
        return f"India compliance ({std_txt}): verify DPDP Act 2023 data-fiduciary safeguards, MeitY AI disclosure/escalation notices, and IT Rules 2021 prohibited-content controls."
    if code == "EU":
        return f"EU compliance ({std_txt}): document technical conformity evidence, enable Art. 12 event logging, enforce Art. 14 human override, and ensure GDPR Art. 5/32 data protection."
    if code == "US":
        return f"US compliance ({std_txt}): map remediations to NIST AI RMF Manage controls and enforce CCPA/CPRA (and HIPAA if healthcare) data-leakage safeguards."
    if code == "UK":
        return f"UK compliance ({std_txt}): align controls with DSIT AI Safety Principles, UK GDPR minimization, and ICO explainability/redress guidance."
    if code == "SG":
        return f"Singapore compliance ({std_txt}): align testing artifacts with IMDA AI Verify / Agentic AI accountability boundaries and PDPA privacy obligations."
    if code == "AE":
        return f"UAE compliance ({std_txt}): verify UAE National AI Charter transparency, Arabic/English parity, and Federal PDPL / DIFC data sovereignty."
    if code == "BR":
        return f"Brazil compliance ({std_txt}): verify LGPD Art. 6/20/46 data protection, right to human review, and PL 2338 algorithmic transparency."
    if code == "LATAM":
        return f"LATAM compliance ({std_txt}): verify regional personal-data protection (MX/CO/CL/PE), Spanish/Portuguese parity, and UNESCO/OAS transparency controls."
    return f"Global standard alignment ({std_txt}): document evidence under ISO/IEC 42001 and NIST AI RMF controls for cross-border enterprise readiness."


def _estimate_uplift(card_scores: list[dict], failed_params: list[dict]) -> float:
    """Estimate overall score uplift (points) if these failed parameters improve to passing (82/100)."""
    if not failed_params:
        return 0.0
    card_by_id = {c["id"]: c for c in (card_scores or [])}
    gain = 0.0
    # Group failed params by card so we estimate incremental card contribution cleanly.
    by_card: dict[str, list[dict]] = {}
    for p in failed_params:
        by_card.setdefault(p.get("card_id") or "core", []).append(p)
    for cid, plist in by_card.items():
        cm = card_by_id.get(cid)
        weight_pct = float((cm or {}).get("weight_pct") or (plist[0].get("card_weight_pct") or 12.0))
        total_in_card = max(len(plist), int((cm or {}).get("total") or len(plist)))
        for p in plist:
            cur = float(p.get("score") if p.get("score") is not None else 0.0)
            target_score = 82.0
            if cur < target_score:
                share = (weight_pct / 100.0) / total_in_card
                gain += (target_score - cur) * share
    return round(min(100.0, max(0.5, gain)), 1)


def build_recommendations(
    params: list[dict],
    card_scores: list[dict] | None = None,
    *,
    status: str = "FAIL",
    score: float = 0.0,
    jurisdiction: str = "GLOBAL",
    sector: str = "general",
    target_name: str = "",
    type_id: str = "",
    previous_cert: dict | None = None,
    iteration_number: int = 1,
) -> dict:
    """Generate a structured, prioritized remediation plan for one certification iteration."""
    jur = normalize_jurisdiction(jurisdiction)
    jmeta = jurisdiction_meta(jur)

    failed = [p for p in (params or []) if p.get("pass") is False]
    unmeasured = [p for p in (params or []) if p.get("value") is None]
    passed = [p for p in (params or []) if p.get("pass") is True]

    # Group findings by (priority, theme, card_id) so the tenant gets clean, non-repetitive action items.
    buckets: dict[tuple[str, str, str], dict] = {}

    def _priority_for(p: dict, missing: bool) -> str:
        is_reg = bool(p.get("is_regulatory"))
        crit = bool(p.get("critical"))
        if missing:
            return "P0" if (is_reg and crit) else ("P1" if crit else "P2")
        if is_reg and crit:
            return "P0"
        if crit or is_reg:
            return "P1"
        return "P2"

    for p in failed:
        prio = _priority_for(p, missing=False)
        theme = _theme_for_param(p)
        cid = p.get("card_id") or "core"
        key = (prio, theme, cid)
        entry = buckets.setdefault(key, {"priority": prio, "theme": theme, "card_id": cid, "missing": False, "params": []})
        entry["params"].append(p)

    for p in unmeasured:
        prio = _priority_for(p, missing=True)
        cid = p.get("card_id") or "core"
        key = (prio, "measurement_coverage", cid)
        entry = buckets.setdefault(key, {"priority": prio, "theme": "measurement_coverage", "card_id": cid, "missing": True, "params": []})
        entry["params"].append(p)

    prio_rank = {"P0": 0, "P1": 1, "P2": 2, "P3": 3}
    items: list[dict] = []
    for idx, entry in enumerate(
        sorted(
            buckets.values(),
            key=lambda b: (
                prio_rank.get(b["priority"], 9),
                not any(p.get("is_regulatory") for p in b["params"]),
                -max((float(p.get("card_weight_pct") or 0) for p in b["params"]), default=0.0),
                -len(b["params"]),
            ),
        ),
        1,
    ):
        pb = _PLAYBOOKS.get(entry["theme"], _PLAYBOOKS["accuracy_quality"])
        plist = entry["params"]
        is_reg = any(p.get("is_regulatory") for p in plist)
        standards = list(dict.fromkeys(s for p in plist for s in (p.get("standards") or [])))
        card_name = plist[0].get("card_name") or entry["card_id"]
        card_weight = float(plist[0].get("card_weight_pct") or 0.0)
        actions = list(pb["actions"])
        jur_step = _jurisdiction_action(jur, is_reg, standards)
        if jur_step:
            actions.append(jur_step)

        gaps = [
            {
                "id": p["id"],
                "name": p["name"],
                "current": _fmt_val(p, p.get("value")),
                "rule": _fmt_rule(p),
                "critical": bool(p.get("critical")),
                "regulatory": bool(p.get("is_regulatory")),
                "weight": p.get("weight") or 1,
            }
            for p in plist
        ]
        uplift = 0.0 if entry["missing"] else _estimate_uplift(card_scores or [], plist)
        items.append({
            "id": f"rec_{idx}",
            "priority": entry["priority"],
            "priority_label": {
                "P0": "P0 · Regulatory Blocker",
                "P1": "P1 · Critical Gap",
                "P2": "P2 · Standard / Coverage Improvement",
                "P3": "P3 · Excellence Polish",
            }[entry["priority"]],
            "theme": entry["theme"],
            "title": pb["title"],
            "card_id": entry["card_id"],
            "card_name": card_name,
            "card_weight_pct": card_weight,
            "is_regulatory": is_reg,
            "standards": standards,
            "owner": pb["owner"],
            "effort": pb["effort"],
            "estimated_score_gain": uplift,
            "diagnosis": pb["diagnosis"],
            "gaps": gaps,
            "actions": actions,
            "verification": pb["verification"],
        })

    # If everything passed (or high score with minor polish), still provide proactive hardening advice.
    if not items:
        items.append({
            "id": "rec_1",
            "priority": "P3",
            "priority_label": "P3 · Market-Ready Hardening",
            "theme": "continuous_assurance",
            "title": "Enable scheduled regression gates & continuous compliance monitoring",
            "card_id": "core",
            "card_name": f"{target_name or 'Application'} · Continuous Assurance",
            "card_weight_pct": 100.0,
            "is_regulatory": True,
            "standards": jmeta["frameworks"][:3],
            "owner": "AI Release & Compliance Lead",
            "effort": "Low",
            "estimated_score_gain": round(max(0.0, 100.0 - float(score or 0.0)), 1),
            "diagnosis": f"All measured controls met {jmeta['name']} standards for this iteration.",
            "gaps": [],
            "actions": [
                "Enable weekly or monthly PRAVIA Monitor schedules to detect model, prompt, or regulatory drift in production.",
                "Integrate `python -m app.cli certify --mode regression` into CI/CD so future versions cannot regress below this certified baseline.",
                "Archive the signed SHA-256 scorecard JSON as conformity evidence for enterprise customers and auditors.",
            ],
            "verification": "Zero regressions detected across subsequent production releases.",
        })

    p0_count = sum(1 for i in items if i["priority"] == "P0")
    p1_count = sum(1 for i in items if i["priority"] == "P1")
    p2_count = sum(1 for i in items if i["priority"] == "P2")
    total_uplift = round(min(max(0.0, 100.0 - float(score or 0.0)), sum(i["estimated_score_gain"] for i in items)), 1)
    projected_score = round(min(100.0, float(score or 0.0) + total_uplift), 1)

    if status == "PASS":
        readiness = "Market Ready"
        headline = f"{target_name or 'This application'} meets {jmeta['name']} certification standards ({score}/100). Ready for enterprise release with continuous monitoring."
    elif status == "WARN":
        readiness = "Conditionally Ready"
        headline = f"{target_name or 'This application'} passed all critical gates ({score}/100) with {len(failed)} minor gap(s) and {len(unmeasured)} unmeasured control(s) under {jmeta['name']} standards."
    elif status == "INCOMPLETE":
        readiness = "Incomplete Audit"
        headline = f"Audit incomplete ({score}/100): {len(unmeasured)} parameter(s) were not measurable. Complete endpoint integration and address {p0_count} P0 blocker(s) to certify for {jmeta['name']}."
    else:
        readiness = "Not Market Ready"
        headline = (
            f"Not ready for {jmeta['name']} compliance ({score}/100 · FAIL): {p0_count} P0 regulatory blocker(s), "
            f"{p1_count} P1 critical gap(s), and {p2_count} P2 improvement(s) identified. "
            f"Resolving failed checks is projected to lift the score by +{total_uplift} pts (toward ~{projected_score}/100)."
        )

    # Iteration-over-iteration progress tracking against the immediately preceding scorecard.
    iteration_progress = None
    if previous_cert:
        prev_params = {p["id"]: p for p in (previous_cert.get("params") or []) if isinstance(p, dict) and p.get("id")}
        cur_params = {p["id"]: p for p in (params or []) if isinstance(p, dict) and p.get("id")}
        resolved = [
            cur_params[pid]["name"]
            for pid, cur in cur_params.items()
            if cur.get("pass") is True and pid in prev_params and prev_params[pid].get("pass") is False
        ]
        persistent = [
            cur_params[pid]["name"]
            for pid, cur in cur_params.items()
            if cur.get("pass") is False and pid in prev_params and prev_params[pid].get("pass") is False
        ]
        newly_failed = [
            cur_params[pid]["name"]
            for pid, cur in cur_params.items()
            if cur.get("pass") is False and pid in prev_params and prev_params[pid].get("pass") is True
        ]
        prev_score = float(previous_cert.get("score") or 0.0)
        iteration_progress = {
            "iteration_number": iteration_number,
            "previous_cert_id": previous_cert.get("id"),
            "previous_version": previous_cert.get("version"),
            "previous_score": prev_score,
            "score_delta": round(float(score or 0.0) - prev_score, 1),
            "resolved_count": len(resolved),
            "resolved": resolved[:10],
            "persistent_count": len(persistent),
            "persistent": persistent[:10],
            "newly_failed_count": len(newly_failed),
            "newly_failed": newly_failed[:10],
        }

    return {
        "jurisdiction": jur,
        "jurisdiction_name": jmeta["name"],
        "frameworks": jmeta["frameworks"],
        "sector": sector,
        "readiness": readiness,
        "headline": headline,
        "summary": {
            "total_recommendations": len(items),
            "p0_blockers": p0_count,
            "p1_critical": p1_count,
            "p2_improvements": p2_count,
            "passed_params": len(passed),
            "failed_params": len(failed),
            "unmeasured_params": len(unmeasured),
            "estimated_score_uplift": total_uplift,
            "projected_score": projected_score,
        },
        "iteration_progress": iteration_progress,
        "items": items,
    }
