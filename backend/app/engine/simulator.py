"""Deterministic workload simulator (PRAVIA_MODE=simulated).

Models a serving engine as a queue with finite capacity. Requests arrive open-loop
(steady or in bursts); excess work queues, long waits time out, timed-out requests may
be retried (retry amplification). The same model drives the portal's charts.

All numbers are SIMULATED and illustrative. In live mode the Load & Burst agent uses
app/loadgen/open_loop.py against real engines instead.
"""
from __future__ import annotations

import random
from dataclasses import dataclass

from ..catalog import gpu_profiles, sim_profiles


@dataclass
class SimConfig:
    duration: int = 540
    base: float = 20
    burst_rps: float = 120
    burst_s: int = 30
    bursts: int = 3
    gap: int = 120
    retries: bool = True
    timeout_ms: int = 8000
    slo_ms: int = 4000
    replicas: int = 1
    gpu_rate: float = 1.40

    @classmethod
    def from_spec(cls, spec) -> "SimConfig":
        gpu = next((g for g in gpu_profiles() if g["id"] == spec.gpu_profile), {"rate": 1.4})
        return cls(
            duration=spec.load.steady.duration_s, base=spec.load.burst.base_rps, burst_rps=spec.load.burst.burst_rps,
            burst_s=spec.load.burst.burst_s, bursts=spec.load.burst.bursts, gap=spec.load.burst.gap_s,
            retries=spec.load.client_retry.max_retries > 0, timeout_ms=spec.latency_slo.client_timeout_ms,
            slo_ms=spec.latency_slo.e2e_ms_p95, replicas=spec.replicas, gpu_rate=gpu["rate"],
        )


def _pct(series: list[list[float]], k: float) -> float:
    v = sorted(p[1] for p in series)
    return v[min(len(v) - 1, int(len(v) * k))]


def simulate(key: str, cfg: SimConfig, seed: int) -> dict:
    p = sim_profiles()[key]
    rnd = random.Random(seed)
    cap = p["cap"] * cfg.replicas * (1 + p["cacheHit"] * 0.15)
    timeout, slo, T = cfg.timeout_ms / 1000, cfg.slo_ms / 1000, cfg.duration
    bursts = [(60 + b * (cfg.burst_s + cfg.gap), 60 + b * (cfg.burst_s + cfg.gap) + cfg.burst_s) for b in range(cfg.bursts)]

    def run(mode: str) -> dict:
        q = retry = sent = uniq = served = tos = ontime = acc = 0.0
        lat, qd = [], []
        for t in range(T):
            rate = cfg.burst_rps if mode == "burst" and any(a <= t < b for a, b in bursts) else cfg.base
            arrivals = rate + retry
            uniq += rate
            sent += arrivals
            srv = min(q + arrivals, cap)
            q = q + arrivals - srv
            qmax, dropped = cap * timeout * 0.9, 0.0
            if q > qmax:
                dropped, q = q - qmax, qmax
            util = min(1.0, arrivals / cap)
            penalty = 0.25 if (mode == "burst" and p["cacheHit"] > 0.4 and any(b <= t < b + 25 for _, b in bursts)) else 0.0
            l = p["base"] * (1 + 0.35 * util * util + penalty) + q / cap + (rnd.random() - 0.5) * 0.18 * p["base"]
            p95 = l * 1.32
            lat.append([t, round(p95, 4)])
            qd.append([t, round(q, 2)])
            tf = min(1.0, 0.35 + (l - timeout) / timeout) if l > timeout else (0.04 if p95 > timeout else 0.0)
            tos += srv * tf + dropped
            served += srv + dropped
            retry = (srv * tf + dropped) * 0.65 if cfg.retries else 0.0
            ot = 1.0 if l <= slo else max(0.0, 1 - (l - slo) / slo * 1.6)
            good = srv * (1 - tf) * ot
            ontime += good
            acc += good * p["quality"] * (1 - rnd.random() * 0.01)
        return {"lat": lat, "qd": qd, "sent": sent, "uniq": uniq, "served": served, "tos": tos, "acc": acc}

    st, bu = run("steady"), run("burst")
    base_p95 = _pct(st["lat"], 0.5)
    recovery = drain = 0
    for _, end in bursts:
        t = end
        while t < T and bu["lat"][t][1] > base_p95 * 1.1:
            t += 1
        recovery = max(recovery, t - end)
        t = end
        while t < T and bu["qd"][t][1] > 1:
            t += 1
        drain = max(drain, t - end)

    hours = T / 3600

    def cost(r: dict) -> float:
        if p.get("api"):
            return r["sent"] * p["pricePerReq"]
        return cfg.gpu_rate * cfg.replicas * hours * (1 + (recovery / T) * 0.5) + r["tos"] * 0.00002

    jit = lambda: (rnd.random() - 0.5) * 0.02  # noqa: E731
    quality = min(0.999, p["quality"] + (rnd.random() - 0.5) * 0.008)
    ag = p["agent"]
    return {
        "key": key, "name": p["name"], "color": p["color"],
        "quality": quality, "judge_agreement": 0.74 + rnd.random() * 0.1,
        "p95_steady": base_p95, "p95_burst": _pct(bu["lat"], 0.95), "p99_burst": _pct(bu["lat"], 0.99),
        "ttft_ms": p["base"] * 0.22 * 1000 * (1 + rnd.random() * 0.1),
        "timeout_steady": st["tos"] / max(1, st["served"]), "timeout_burst": bu["tos"] / max(1, bu["served"]),
        "retry_amp": bu["sent"] / max(1, bu["uniq"]), "recovery_s": recovery, "drain_s": drain,
        "goodput_steady": st["acc"] / T, "goodput_burst": bu["acc"] / T,
        "caor_steady": cost(st) / max(1, st["acc"]), "caor_burst": cost(bu) / max(1, bu["acc"]),
        "agent": {"tool": ag["tool"] + jit(), "schema": min(0.999, ag["schema"] + jit() / 2), "ctx": ag["ctx"] + jit(),
                  "comp": ag["comp"] + jit(), "passk": ag["passk"] + jit()},
        "series_steady": st["lat"], "series_burst": bu["lat"], "queue": bu["qd"], "bursts": bursts,
    }


def summary(r: dict) -> dict:
    """Compact, storable result (RunResultSummary schema)."""
    return {
        "target": r["name"], "key": r["key"],
        "quality_pass_rate": round(r["quality"], 4), "judge_agreement_kappa": round(r["judge_agreement"], 2),
        "ttft_ms_p95": round(r["ttft_ms"]), "e2e_s_p95_steady": round(r["p95_steady"], 2),
        "e2e_s_p95_burst": round(r["p95_burst"], 2), "e2e_s_p99_burst": round(r["p99_burst"], 2),
        "timeout_rate_burst": round(r["timeout_burst"], 4), "retry_amplification": round(r["retry_amp"], 3),
        "recovery_s": r["recovery_s"], "queue_drain_s": r["drain_s"], "goodput_rps_burst": round(r["goodput_burst"], 2),
        "caor_usd_per_1k_steady": round(r["caor_steady"] * 1000, 3), "caor_usd_per_1k_burst": round(r["caor_burst"] * 1000, 3),
        "agent": {k2: round(v, 3) for k2, v in {"tool_call_accuracy": r["agent"]["tool"], "schema_validity": r["agent"]["schema"],
                  "context_retention": r["agent"]["ctx"], "task_completion": r["agent"]["comp"], "pass_k": r["agent"]["passk"]}.items()},
    }
