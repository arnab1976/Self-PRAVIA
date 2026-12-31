"""Scorecard maths.

Each parameter has a threshold (the pass rule), an ideal value and a worst value.
  worst -> 0 points, threshold -> 75 points, ideal -> 100 points (linear in between).
Group score  = weighted mean of its parameter scores (critical parameters count double).
Overall      = weighted mean of group scores (Correct 40, Reliable 25, Fast 20, Worth 15 by default).
Status       = FAIL if any critical rule is broken (score never overrides this),
               WARN if only non-critical rules are missed, PASS if every rule is met.
"""
from __future__ import annotations

from ..catalog import target_catalog
from .profiles import SAFETY_FLOOR, scenario_threshold


def effective_threshold(param: dict, overrides: dict | None, scenario: str = "staging") -> float:
    """Scenario sets the starting rule. A tenant may edit it for that scenario, within the parameter range.
    Safety floors cannot be loosened past the catalog rule."""
    base = scenario_threshold(param, scenario)
    o = (overrides or {}).get(param["id"])
    value = base if o is None else float(o)
    low, high = (min(param["worst"], param["ideal"]), max(param["worst"], param["ideal"]))
    value = min(high, max(low, value))
    catalog = float(param["threshold"])
    if param["id"] in SAFETY_FLOOR or param.get("is_regulatory"):
        if param["direction"] == "higher":
            value = max(value, catalog)
        else:
            value = min(value, catalog)
    return value


def passes(param: dict, value: float, threshold: float) -> bool:
    return value >= threshold if param["direction"] == "higher" else value <= threshold


def param_score(param: dict, value: float, threshold: float) -> float:
    i, w = param["ideal"], param["worst"]
    hi = param["direction"] == "higher"
    if passes(param, value, threshold):
        span = (i - threshold) if hi else (threshold - i)
        if span <= 0:
            return 100.0
        gain = (value - threshold) if hi else (threshold - value)
        return round(75 + 25 * min(1.0, gain / span), 1)
    span = (threshold - w) if hi else (w - threshold)
    if span <= 0:
        return 0.0
    left = (value - w) if hi else (w - value)
    return round(max(0.0, 75 * left / span), 1)


def build_scorecard(ttype: dict, values: dict[str, float | None], overrides: dict | None = None,
                    live: bool = False, connection_ok: bool = True, scenario: str = "staging") -> dict:
    cat = target_catalog()
    gw: dict[str, float] = cat["group_weights"]
    rows, reasons = [], []
    for p in ttype["params"]:
        v = values.get(p["id"])
        thr = effective_threshold(p, overrides, scenario)
        if v is None:
            rows.append({**p, "threshold": thr, "value": None, "score": None, "pass": None,
                         "availability": "not_available"})
            continue
        ok = passes(p, v, thr)
        rows.append({**p, "threshold": thr, "value": v, "score": param_score(p, v, thr), "pass": ok,
                     "availability": "calculated"})
        if not ok:
            op = ">=" if p["direction"] == "higher" else "<="
            stds = p.get("standards") or []
            reg_tag = f" [{stds[0]}]" if (p.get("is_regulatory") and stds) else ""
            reasons.append({
                "param": p["id"],
                "critical": p["critical"],
                "regulatory": bool(p.get("is_regulatory")),
                "text": f'{p["name"]} {v}{"" if p["unit"] in ("count",) else " " + p["unit"]} breaks rule {op} {thr}'
                        + (" (regulatory critical)" if p.get("is_regulatory") and p["critical"]
                           else (" (critical)" if p["critical"] else (" (regulatory)" if p.get("is_regulatory") else "")))
                        + reg_tag,
            })

    groups = {}
    for g in cat["groups"]:
        gr = [r for r in rows if r["group"] == g and r["score"] is not None]
        if gr:
            groups[g] = round(sum(r["score"] * r["weight"] for r in gr) / sum(r["weight"] for r in gr), 1)

    # Card-level weighted breakdown when evaluation cards carry explicit weight_pct.
    card_scores: list[dict] = []
    cards_meta = ttype.get("cards") or []
    if cards_meta:
        for cm in cards_meta:
            cid = cm["id"]
            c_rows = [r for r in rows if r.get("card_id") == cid]
            c_meas = [r for r in c_rows if r["score"] is not None]
            c_score = (
                round(sum(r["score"] * r["weight"] for r in c_meas) / sum(r["weight"] for r in c_meas), 1)
                if c_meas else None
            )
            wp = float(cm.get("weight_pct") or 0.0)
            card_scores.append({
                "id": cid,
                "name": cm["name"],
                "is_regulatory": bool(cm.get("is_regulatory")),
                "standards": list(cm.get("standards") or []),
                "weight_pct": wp,
                "score": c_score,
                "weighted_points": round(c_score * wp / 100.0, 2) if c_score is not None else None,
                "measured": len(c_meas),
                "total": len(c_rows),
            })

    scored_cards = [c for c in card_scores if c["score"] is not None and c["weight_pct"] > 0]
    if scored_cards:
        cw_sum = sum(c["weight_pct"] for c in scored_cards) or 1.0
        overall = round(sum(c["score"] * c["weight_pct"] for c in scored_cards) / cw_sum, 1)
    else:
        tot_w = sum(gw[g] for g in groups) or 1
        overall = round(sum(groups[g] * gw[g] for g in groups) / tot_w, 1)

    measured = [r for r in rows if r["pass"] is not None]
    unmeasured_critical = [r for r in rows if r["critical"] and r["pass"] is None]
    unmeasured_minor = [r for r in rows if not r["critical"] and r["pass"] is None]
    if live and not connection_ok:
        status = "FAIL"
        reasons.insert(0, {"param": "connection", "critical": True, "text": "Endpoint unreachable - certification cannot pass"})
    elif any(r["critical"] and not r["pass"] for r in measured):
        status = "FAIL"
    elif live and unmeasured_critical:
        status = "INCOMPLETE"
        for r in unmeasured_critical:
            reasons.append({"param": r["id"], "critical": True, "text": f'{r["name"]} is not available for this application (critical)'})
    elif any(not r["pass"] for r in measured):
        status = "WARN"
    elif live and unmeasured_minor:
        status = "WARN"
        reasons.append({"param": "coverage", "critical": False,
                        "text": f"{len(unmeasured_minor)} non-critical parameter(s) are not available for this application"})
    else:
        status = "PASS"
    return {
        "score": overall,
        "status": status,
        "groups": groups,
        "card_scores": card_scores,
        "params": rows,
        "reasons": reasons,
        "measured": len(measured),
        "unmeasured": len(rows) - len(measured),
    }


def compare_with_baseline(current: dict, baseline: dict | None) -> list[dict]:
    """Regression check: critical parameters that got worse, or newly failing rules."""
    if not baseline:
        return []
    base = {p["id"]: p for p in baseline.get("params", [])}
    out = []
    for p in current["params"]:
        b = base.get(p["id"])
        if not b or p["score"] is None or b.get("score") is None:
            continue
        delta = round(p["score"] - b["score"], 1)
        newly_failing = b.get("pass") and not p["pass"]
        if newly_failing or (p["critical"] and delta <= -5):
            out.append({"param": p["id"], "name": p["name"], "before": b["value"], "after": p["value"], "delta_score": delta,
                        "critical": p["critical"], "newly_failing": bool(newly_failing)})
    return out
