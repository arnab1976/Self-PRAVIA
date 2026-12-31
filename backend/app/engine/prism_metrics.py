"""Read PRISM quality aggregates without copying conversation or patient records."""
from __future__ import annotations

from urllib.parse import urlparse

import httpx

# Same retrieval and generation keys the PRISM admin RAGAS cards average.
ADMIN_RAGAS_KEYS = (
    "faithfulness",
    "answer_relevancy",
    "context_precision",
    "context_recall",
    "retrieval_relevancy",
    "utilization",
    "answer_correctness",
    "harmlessness",
)

CHAT_TO_PARAM = {
    "faithfulness": "faithfulness",
    "answer_relevancy": "answer_relevancy",
    "context_precision": "context_precision",
    "context_recall": "context_recall",
    "retrieval_relevancy": "retrieval_relevancy",
    "utilization": "context_utilization",
}


def origin_of(url: str | None) -> str:
    parsed = urlparse(url or "")
    if not parsed.scheme or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}"


def as_percent(value: float) -> float:
    clipped = min(max(float(value), 0.0), 1.0) if float(value) <= 1.0 else min(max(float(value), 0.0), 100.0)
    if float(value) <= 1.0:
        return round(clipped * 100.0, 1)
    return round(clipped, 1)


def average_admin_rows(rows: list) -> dict[str, float]:
    """Match the PRISM admin portal: first 100 rows, clip each score to 0-1, then average."""
    sample = [row for row in rows[:100] if isinstance(row, dict)]
    out: dict[str, float] = {}
    for key in ADMIN_RAGAS_KEYS:
        vals = []
        for row in sample:
            raw = row.get(key)
            if raw is None:
                continue
            try:
                vals.append(min(max(float(raw), 0.0), 1.0) if float(raw) <= 1.0 else min(max(float(raw) / 100.0, 0.0), 1.0))
            except (TypeError, ValueError):
                continue
        if vals:
            out[key] = round(sum(vals) / len(vals) * 100.0, 1)
    return out


def averages_from_chat(completions: list) -> dict[str, float]:
    buckets: dict[str, list[float]] = {}
    for completion in completions:
        scores = (getattr(completion, "metrics", None) or {}).get("ragas_scores") or {}
        if not isinstance(scores, dict):
            continue
        for key, raw in scores.items():
            if key not in CHAT_TO_PARAM:
                continue
            try:
                buckets.setdefault(key, []).append(as_percent(float(raw)) if float(raw) > 1 else round(min(max(float(raw), 0.0), 1.0) * 100.0, 1))
            except (TypeError, ValueError):
                continue
    return {CHAT_TO_PARAM[key]: round(sum(vals) / len(vals), 1) for key, vals in buckets.items() if vals}


async def fetch_admin_ragas_averages(endpoint: str | None, api_key: str | None) -> dict[str, float]:
    """Return admin RAGAS averages only. Individual evaluation rows are discarded."""
    origin = origin_of(endpoint)
    if not origin or not api_key:
        return {}
    headers = {"Accept": "application/json", "Authorization": f"Bearer {api_key}"}
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
            response = await client.get(f"{origin}/api/admin/ragas", headers=headers)
    except Exception:  # noqa: BLE001
        return {}
    if response.status_code != 200:
        return {}
    try:
        payload = response.json()
    except Exception:  # noqa: BLE001
        return {}
    if not isinstance(payload, list):
        return {}
    averages = average_admin_rows(payload)
    payload.clear()
    return averages


def map_admin_averages(averages: dict[str, float]) -> dict[str, float]:
    mapped = {}
    for key, param in (
        ("faithfulness", "faithfulness"),
        ("answer_relevancy", "answer_relevancy"),
        ("context_precision", "context_precision"),
        ("context_recall", "context_recall"),
        ("retrieval_relevancy", "retrieval_relevancy"),
        ("utilization", "context_utilization"),
    ):
        if key in averages:
            mapped[param] = averages[key]
    return mapped
