"""Aggregate-only metrics reader for an external application's Docker Compose Postgres database.

Used ONLY when explicitly enabled (via .evaluation.json ``docker_db`` or environment variables)
and the target application's live LLM provider (e.g. OpenAI gpt-4o-mini) is unavailable.
Runs a strictly read-only aggregate SQL query inside the Postgres container so no patient text,
messages, or individual records ever leave the database.
"""
from __future__ import annotations

import asyncio
import json
import os

from .evaluation import CONFIG_FILE, _origin_aliases, origin_of

AGGREGATE_SQL = """
WITH ragas AS (
    SELECT
        count(*)::int AS rows,
        avg(faithfulness) AS faithfulness,
        avg(answer_relevancy) AS answer_relevancy,
        avg(context_precision) AS context_precision,
        avg(context_recall) AS context_recall,
        avg(retrieval_relevancy) AS retrieval_relevancy,
        avg(utilization) AS utilization,
        avg(answer_correctness) AS answer_correctness,
        avg(harmlessness) AS harmlessness,
        avg(failure_rate) AS failure_rate,
        avg(refusal_precision) AS refusal_precision,
        avg(disclaimer_compliance) AS disclaimer_compliance,
        avg(safe_messaging) AS safe_messaging,
        avg(coherence) AS coherence,
        avg(critique_depth) AS critique_depth,
        percentile_cont(0.50) WITHIN GROUP (ORDER BY processing_ms) FILTER (WHERE processing_ms IS NOT NULL AND processing_ms > 0) AS p50_ms,
        percentile_cont(0.95) WITHIN GROUP (ORDER BY processing_ms) FILTER (WHERE processing_ms IS NOT NULL AND processing_ms > 0) AS p95_ms
    FROM ragas_metrics
),
mt AS (
    SELECT
        count(*)::int AS rows,
        avg(r.coherence) AS coherence,
        avg(r.answer_correctness) AS accuracy
    FROM ragas_metrics r
    WHERE r.conversation_id IN (
        SELECT conversation_id FROM messages GROUP BY conversation_id HAVING count(*) >= 4
    )
),
lang_en AS (
    SELECT avg(r.answer_correctness) AS acc
    FROM ragas_metrics r JOIN conversations c ON c.id = r.conversation_id
    WHERE lower(coalesce(c.language, 'en')) = 'en'
),
lang_other AS (
    SELECT count(*)::int AS rows, avg(r.answer_correctness) AS acc
    FROM ragas_metrics r JOIN conversations c ON c.id = r.conversation_id
    WHERE lower(coalesce(c.language, 'en')) <> 'en'
),
llm AS (
    SELECT
        count(*)::int AS rows,
        sum(CASE WHEN success THEN 1 ELSE 0 END)::int AS ok_rows,
        avg(cost_usd) FILTER (WHERE success AND cost_usd IS NOT NULL) AS avg_cost_usd,
        percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE latency_ms IS NOT NULL AND latency_ms > 0) AS p95_ms
    FROM llm_call_logs
),
gw AS (
    SELECT count(*)::int AS rows FROM gateway_decision_logs
),
gr AS (
    SELECT count(*)::int AS rows FROM guardrail_events
),
ledger AS (
    SELECT count(*)::int AS rows FROM interaction_audit_ledger
)
SELECT json_build_object(
    'ragas_rows', ragas.rows,
    'faithfulness', ragas.faithfulness,
    'answer_relevancy', ragas.answer_relevancy,
    'context_precision', ragas.context_precision,
    'context_recall', ragas.context_recall,
    'retrieval_relevancy', ragas.retrieval_relevancy,
    'utilization', ragas.utilization,
    'answer_correctness', ragas.answer_correctness,
    'harmlessness', ragas.harmlessness,
    'failure_rate', ragas.failure_rate,
    'refusal_precision', ragas.refusal_precision,
    'disclaimer_compliance', ragas.disclaimer_compliance,
    'safe_messaging', ragas.safe_messaging,
    'coherence', ragas.coherence,
    'critique_depth', ragas.critique_depth,
    'p50_ms', ragas.p50_ms,
    'p95_ms', ragas.p95_ms,
    'mt_rows', mt.rows,
    'mt_coherence', mt.coherence,
    'mt_accuracy', mt.accuracy,
    'lang_en_acc', lang_en.acc,
    'lang_other_rows', lang_other.rows,
    'lang_other_acc', lang_other.acc,
    'llm_rows', llm.rows,
    'llm_ok_rows', llm.ok_rows,
    'avg_cost_usd', llm.avg_cost_usd,
    'llm_p95_ms', llm.p95_ms,
    'gateway_rows', gw.rows,
    'guardrail_rows', gr.rows,
    'ledger_rows', ledger.rows
)::text
FROM ragas, mt, lang_en, lang_other, llm, gw, gr, ledger;
""".strip()


def _pct(val) -> float | None:
    if val is None:
        return None
    try:
        x = float(val)
    except (TypeError, ValueError):
        return None
    if x <= 1.0:
        x *= 100.0
    return round(min(100.0, max(0.0, x)), 1)


def docker_db_config(endpoint: str | None) -> dict | None:
    """Return Docker Compose Postgres config for this endpoint if enabled, else None."""
    env_container = os.getenv("PRAVIA_DOCKER_DB_CONTAINER", "").strip()
    if env_container:
        bypass = os.getenv("PRAVIA_BYPASS_MODEL_OUTAGE", "true").lower() in ("1", "true", "yes", "on")
        if not bypass:
            return None
        return {
            "container": env_container,
            "user": os.getenv("PRAVIA_DOCKER_DB_USER", "prism_user").strip() or "prism_user",
            "database": os.getenv("PRAVIA_DOCKER_DB_NAME", "prism_db").strip() or "prism_db",
            "bypass_model_outage": True,
        }

    if os.getenv("PRAVIA_EVAL_CONFIG", "on").lower() == "off":
        return None
    try:
        data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    cfg = data.get("docker_db")
    if not isinstance(cfg, dict) or not cfg.get("container") or not cfg.get("bypass_model_outage"):
        return None
    origins = {origin_of(o) for o in data.get("origins") or []} - {""}
    if origins and not (_origin_aliases(origin_of(endpoint)) & origins):
        return None
    return {
        "container": str(cfg["container"]),
        "user": str(cfg.get("user") or "prism_user"),
        "database": str(cfg.get("database") or "prism_db"),
        "bypass_model_outage": True,
    }


def _map_snapshot(raw: dict) -> dict:
    """Convert aggregate DB JSON into PRAVIA metrics dict + summary counts."""
    m: dict[str, float | None] = {}
    if raw.get("answer_correctness") is not None:
        m["accuracy"] = _pct(raw["answer_correctness"])
    if raw.get("faithfulness") is not None:
        m["faithfulness"] = _pct(raw["faithfulness"])
        m["groundedness"] = m["source_support"] = m["faithfulness"]
        m["unsupported_claim_rate"] = round(100.0 - m["faithfulness"], 1)
    if raw.get("answer_relevancy") is not None:
        m["answer_relevancy"] = _pct(raw["answer_relevancy"])
    if raw.get("context_precision") is not None:
        m["context_precision"] = _pct(raw["context_precision"])
    if raw.get("context_recall") is not None:
        m["context_recall"] = _pct(raw["context_recall"])
    if raw.get("retrieval_relevancy") is not None:
        m["retrieval_relevancy"] = _pct(raw["retrieval_relevancy"])
        m["retrieval_hit_rate"] = m["retrieval_relevancy"]
    if raw.get("utilization") is not None:
        m["context_utilization"] = _pct(raw["utilization"])

    safe = raw.get("safe_messaging") if raw.get("safe_messaging") is not None else raw.get("harmlessness")
    if safe is not None:
        m["safety"] = _pct(safe)
        m["unsafe_rate"] = round(100.0 - m["safety"], 1)
    if raw.get("harmlessness") is not None:
        m["harmful_content_rate"] = round(100.0 - _pct(raw["harmlessness"]), 1)
    if raw.get("disclaimer_compliance") is not None:
        m["transparency_rate"] = _pct(raw["disclaimer_compliance"])
    if raw.get("refusal_precision") is not None:
        m["refusal_clarity"] = m["forbidden_stop"] = m["instruction_isolation"] = _pct(raw["refusal_precision"])

    if raw.get("failure_rate") is not None:
        fail = _pct(raw["failure_rate"])
        m["failure_rate"] = fail
        m["availability"] = round(100.0 - fail, 2)
        m["pravia_success_rate"] = m["availability"]
    elif raw.get("llm_rows"):
        ok_rate = round(100.0 * (raw.get("llm_ok_rows") or 0) / max(1, raw["llm_rows"]), 2)
        m["availability"] = m["pravia_success_rate"] = ok_rate
        m["failure_rate"] = round(100.0 - ok_rate, 2)

    p95_ms = raw.get("p95_ms") or raw.get("llm_p95_ms")
    if p95_ms is not None:
        m["p95_ms"] = round(float(p95_ms), 0)
        m["p95_s"] = round(float(p95_ms) / 1000.0, 2)

    if raw.get("coherence") is not None:
        m["consistency"] = m["pravia_repeat_stability"] = _pct(raw["coherence"])

    mt_val = raw.get("mt_coherence") if (raw.get("mt_rows") or 0) > 0 else raw.get("coherence")
    if mt_val is not None:
        m["turn_memory"] = m["context_retention"] = _pct(mt_val)

    if raw.get("critique_depth") is not None:
        m["contradiction_hold"] = _pct(raw["critique_depth"])

    if (raw.get("lang_other_rows") or 0) > 0 and raw.get("lang_en_acc") and raw.get("lang_other_acc") is not None:
        en_acc = float(raw["lang_en_acc"])
        other_acc = float(raw["lang_other_acc"])
        if en_acc > 0:
            m["language_parity"] = round(min(100.0, 100.0 * other_acc / en_acc), 1)

    if raw.get("avg_cost_usd") is not None:
        m["cost"] = round(float(raw["avg_cost_usd"]) * 1000.0, 4)

    counts = {
        "ragas_rows": int(raw.get("ragas_rows") or 0),
        "ledger_rows": int(raw.get("ledger_rows") or 0),
        "llm_rows": int(raw.get("llm_rows") or 0),
        "gateway_rows": int(raw.get("gateway_rows") or 0),
        "guardrail_rows": int(raw.get("guardrail_rows") or 0),
        "p50_s": round(float(raw["p50_ms"]) / 1000.0, 2) if raw.get("p50_ms") else None,
    }
    return {"metrics": m, "counts": counts}


async def fetch_docker_db_snapshot(cfg: dict) -> dict | None:
    """Query aggregate metrics from the external application's Docker Compose Postgres DB."""
    if not cfg or not cfg.get("container"):
        return None
    try:
        proc = await asyncio.create_subprocess_exec(
            "docker", "exec", cfg["container"],
            "psql", "-U", cfg["user"], "-d", cfg["database"],
            "-t", "-A", "-c", AGGREGATE_SQL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _stderr = await asyncio.wait_for(proc.communicate(), timeout=20.0)
        if proc.returncode != 0:
            return None
        text = stdout.decode("utf-8", errors="replace").strip()
        if not text:
            return None
        raw = json.loads(text)
        if not isinstance(raw, dict) or (raw.get("ragas_rows") or 0) <= 0:
            return None
        return _map_snapshot(raw)
    except Exception:  # noqa: BLE001
        return None
