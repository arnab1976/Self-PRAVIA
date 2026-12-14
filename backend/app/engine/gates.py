"""Policy gates, recommendation and evidence-pack integrity."""
from __future__ import annotations

import hashlib
import json

from ..schemas import Gates


def gate_for(result: dict, gates: Gates, slo_s: float, run_id: str) -> dict:
    checks = [
        {"metric": "quality_pass_rate", "value": round(result["quality"], 4), "threshold": gates.min_quality_pass_rate, "op": ">=",
         "pass": result["quality"] >= gates.min_quality_pass_rate},
        {"metric": "timeout_rate_burst", "value": round(result["timeout_burst"], 4), "threshold": gates.max_timeout_rate, "op": "<=",
         "pass": result["timeout_burst"] <= gates.max_timeout_rate},
        {"metric": "recovery_s", "value": result["recovery_s"], "threshold": gates.max_recovery_s, "op": "<=",
         "pass": result["recovery_s"] <= gates.max_recovery_s},
        {"metric": "caor_usd_per_1k_burst", "value": round(result["caor_burst"] * 1000, 3), "threshold": gates.max_caor_usd_per_1k,
         "op": "<=", "pass": result["caor_burst"] * 1000 <= gates.max_caor_usd_per_1k},
        {"metric": "e2e_s_p95_steady", "value": round(result["p95_steady"], 2), "threshold": slo_s, "op": "<=",
         "pass": result["p95_steady"] <= slo_s},
    ]
    return {
        "run_id": run_id, "target": result["name"],
        "decision": "PASS" if all(c["pass"] for c in checks) else "FAIL",
        "checks": checks,
        "reasons": [f'{c["metric"]} {c["value"]} violates {c["op"]} {c["threshold"]}' for c in checks if not c["pass"]],
    }


def recommend(results: list[dict], decisions: list[dict], use_case: str) -> tuple[dict | None, str]:
    passing = sorted([r for r, d in zip(results, decisions) if d["decision"] == "PASS"], key=lambda r: r["caor_burst"])
    if passing:
        b = passing[0]
        return b, (f'Adopt {b["name"]} for {use_case}: it passes every gate with the lowest CAOR under burst '
                   f'(${b["caor_burst"] * 1000:.3f} per 1,000 good responses).')
    best = min(results, key=lambda r: r["caor_burst"])
    return None, (f'No target passes all gates for {use_case}. Closest candidate is {best["name"]}. '
                  "Consider adding replicas, raising client timeout, or relaxing burst SLOs, then re-run.")


def seal(pack: dict) -> dict:
    """Attach SHA-256 integrity hash. In production, sign the hash with Sigstore/cosign."""
    body = json.dumps(pack, sort_keys=True, default=str).encode()
    digest = hashlib.sha256(body).hexdigest()
    pack["integrity"] = {"sha256": digest, "signature": f"cosign:unsigned-dev:{digest[:16]}"}
    return pack
