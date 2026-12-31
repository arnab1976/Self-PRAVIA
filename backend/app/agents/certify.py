"""Certification pipeline: classifier -> profile -> privacy -> connector -> measuring agents -> scorecard -> gate -> scribe.

Measuring agent per parameter group depends on the target type:
  Correct & safe : Quality Judge (text), Agent Reliability Tester (agents/tools), Vision / Voice / Retrieval / ML scorers,
                   Trust Calibration (people)
  Fast, Reliable : Load & Burst (systems) or the modality scorer
  Worth the money: Cost Analyst
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timezone

from ..catalog import agent as agent_meta, category, target_type
from ..config import get_mode
from ..engine.connect import apply_connection_result, check_connection
from ..engine.clinical_eval import OUTAGE_PREFIX, default_items
from ..engine.evaluation import profile_description
from ..engine.evidence import seal
from ..engine.measure import live_values, simulate_values
from ..engine.profiles import clinical_application, resolve_profile
from ..engine.recommendations import build_recommendations
from ..engine.scoring import build_scorecard, compare_with_baseline
from .privacy import items_for, mask

MODALITY = {"A8": "vision", "A9": "voice", "B16": "retrieval", "C20": "mlscore", "C21": "mlscore", "C22": "mlscore", "E27": "trust"}
AGENTIC = {"A3", "A4", "B19"}


def measuring_agent(type_id: str, group: str) -> str:
    if group == "W":
        return "cost"
    if type_id in MODALITY:
        return MODALITY[type_id]
    if group == "C":
        return "agenttest" if type_id in AGENTIC else "judge"
    return "traffic"


class CertContext:
    def __init__(self, cert_id: str, target, tenant: dict, actor: str, mode: str, on_event=None):
        self.cert_id, self.target, self.tenant, self.actor, self.mode = cert_id, target, tenant, actor, mode
        self.events: list[dict] = []
        self._on_event = on_event

    def emit(self, agent_id: str, message: str, level: str = "info", phase: str = "run") -> None:
        meta = agent_meta(agent_id) or {"name": agent_id}
        evt = {"ts": datetime.now(timezone.utc).isoformat(), "agent_id": agent_id, "phase": phase,
               "agent": meta["name"].replace(" Agent", ""), "message": message, "level": level}
        self.events.append(evt)
        if self._on_event:
            self._on_event(evt)


def new_cert_id() -> str:
    now = datetime.now(timezone.utc)
    return f"cert_{now:%Y%m%d_%H%M%S}_{secrets.token_hex(3)}"


def _fmt(p: dict) -> str:
    v = p["value"]
    if v is None:
        return f'{p["name"]}: not measured'
    unit = "" if p["unit"] == "count" else (p["unit"] if p["unit"] in ("%", "x") else " " + p["unit"])
    op = ">=" if p["direction"] == "higher" else "<="
    return f'{p["name"]}: {v}{unit} (rule {op} {p["threshold"]}) {"OK" if p["pass"] else "BREAKS RULE"}'


async def certify(target, tenant: dict, actor: str, mode: str = "certify", baseline: dict | None = None,
                  seed: int = 1, cert_id: str | None = None, on_progress=None,
                  previous_cert: dict | None = None, iteration_number: int = 1) -> dict:
    base = target_type(target.type_id)
    if not base:
        raise ValueError(f"Unknown target type {target.type_id}")

    def report(**kwargs) -> None:
        if on_progress:
            on_progress(**kwargs)

    live = get_mode() == "live"
    report(progress=10, stage=f"Connecting to {target.endpoint or target.name}...")
    conn = await check_connection(target, live=live)
    description = profile_description(target.description, target.endpoint) if conn.get("evaluation") else target.description
    jurisdiction = getattr(target, "jurisdiction", None) or "GLOBAL"
    sector = getattr(target, "sector", None) or "general"
    card_weights = getattr(target, "card_weights", None) or {}
    tt = resolve_profile(base, list(target.param_packs or []), target.name, description, jurisdiction, sector, card_weights)
    target.param_packs = tt["param_packs"]
    scenario = getattr(target, "scenario", None) or "staging"
    cat = category(tt["cat"])
    ctx = CertContext(cert_id or new_cert_id(), target, tenant, actor, mode,
                      on_event=(lambda evt: report(event=evt)) if on_progress else None)
    crit = sum(p["critical"] for p in tt["params"])

    report(progress=15, stage="Loading test profile & screening test data...")

    ctx.emit("orchestrator", f"{mode.title()} {ctx.cert_id} planned for {target.name} v{target.version} ({tenant['name']})", phase="plan")
    ctx.emit("classifier", f"Target type {tt['id']} {tt['name']} in category {cat['id']} {cat['name']} confirmed (one type per target).", "ok", "plan")
    tight = {k: v for k, v in (target.overrides or {}).items()}
    sources = {}
    for param in tt["params"]:
        sources[param.get("source") or "application"] = sources.get(param.get("source") or "application", 0) + 1
    ctx.emit("profile", f"PRAVIA regulatory profile loaded ({tt.get('jurisdiction', 'GLOBAL')} · {tt.get('sector', 'general')}): "
             f"{len(tt.get('cards') or [])} weighted cards ({tt.get('regulatory_weight_pct', 0):.1f}% regulatory weight), "
             f"{len(tt['params'])} parameters, {crit} critical; "
             + ", ".join(f"{name} {count}" for name, count in sources.items())
             + f"; scenario {scenario}"
             + (f"; {len(tight)} threshold edit(s)" if tight else "; scenario thresholds"), phase="plan")
    clinical = clinical_application(target.name, description)
    source_items = items_for(target, clinical)
    count = target.test_items or len(source_items)
    if conn.get("evaluation") and not target.test_pack:
        source_items = default_items({"languages": ["en", "es", "hi"]})
        count = len(source_items)
    items, red = mask(source_items)
    ctx.emit("privacy", f"Test data screened: {count} synthetic or de-identified items, {red} personal-data fields masked. Scorecard keeps aggregate rates only.", "ok", "connect")

    apply_connection_result(target, conn)
    if conn.get("evaluation"):
        ctx.emit("connector", conn["notice"], "ok", "connect")
    if conn["ok"]:
        ctx.emit("connector", f"Endpoint {target.endpoint or '(simulated)'} {conn['status']}; version {target.version} recorded in lineage", "ok", "connect")
    else:
        ctx.emit("connector", f"Endpoint {target.endpoint or '(none)'} unreachable: {conn.get('error') or 'health check failed'}", "error", "connect")

    notes: list[str] = []
    eval_auth = bool(live and conn.get("evaluation_auth"))
    auth_blocked = eval_auth or bool(live and conn.get("ok") and conn.get("needs_auth") and not target.api_key_enc and not getattr(target, "admin_key_enc", ""))
    if live:
        if eval_auth:
            values = {p["id"]: None for p in tt["params"]}
            notes.append("Testing without a care plan needs an admin login for this application. Save one on the connection and re-run.")
            ctx.emit("connector", "Evaluation route needs an admin login; unanswered calls were not scored.", "error", "connect")
        elif auth_blocked:
            values = {p["id"]: None for p in tt["params"]}
            notes.append(
                "Chat requires a PRISM access token. The endpoint is reachable, but /api/chat returned 401 Not authenticated. "
                "Save the token on the connection and re-run. Quality parameters were left unmeasured."
            )
            ctx.emit("connector", "Chat requires an access token; certification will not score unanswered calls as zero quality.", "error", "connect")
        elif conn["ok"]:
            report(progress=20, stage="Running live probes against target...")
            values, notes = await live_values(tt, target, items, channel=conn.get("channel"), on_progress=on_progress)
        else:
            values = {p["id"]: None for p in tt["params"]}
            notes.append(conn.get("error") or "Endpoint unreachable")
        for n in notes:
            ctx.emit("orchestrator", n, "warn", "measure")
    else:
        values = simulate_values(tt, target.id, target.version, target.sim_quality, seed)
    report(progress=90, stage="Calculating scorecard & sealing evidence...")
    card = build_scorecard(tt, values, target.overrides, live=live, connection_ok=conn["ok"] if live else True, scenario=scenario)
    model_outage = next((n for n in notes if n.startswith(OUTAGE_PREFIX)), "") if conn.get("evaluation") else ""
    if eval_auth:
        card["status"] = "INCOMPLETE"
        card["reasons"] = [{"param": "auth", "critical": True,
                            "text": "An admin login is needed to test this application without a care plan"}]
    elif conn.get("evaluation") and not any(v is not None for v in values.values()):
        card["status"] = "INCOMPLETE"
        card["reasons"] = [{"param": "evaluation", "critical": True, "text": notes[0] if notes else "No answers received"}]
    elif model_outage:
        cause = model_outage.split(". ")[0]
        card["reasons"].insert(0, {"param": "model", "critical": True, "text": cause})
        if card["status"] in ("PASS", "WARN"):
            card["status"] = "INCOMPLETE"
    elif not conn.get("evaluation") and (auth_blocked or any("401" in n or "access token" in n.lower() for n in notes)):
        card["status"] = "INCOMPLETE"
        card["reasons"].insert(0, {"param": "auth", "critical": True,
                                   "text": "Chat requires an access token - quality parameters were not measured"})

    for g in ("C", "R", "F", "W"):
        rows = [p for p in card["params"] if p["group"] == g]
        if not rows:
            continue
        aid = measuring_agent(tt["id"], g)
        addon = tt.get("status") == "addon" and aid in ("vision", "voice", "retrieval", "mlscore")
        for r in rows:
            lvl = "info" if r["pass"] is None else ("ok" if r["pass"] else ("error" if r["critical"] else "warn"))
            ctx.emit(aid, _fmt(r) + (" [simulated add-on module]" if addon and not live else ""), lvl, "measure")

    regress = compare_with_baseline(card, baseline) if mode == "regression" else []
    if mode == "regression":
        if baseline:
            ctx.emit("drift", f"Compared with last passing scorecard {baseline.get('id')} (v{baseline.get('version')}): "
                     + (f"{len(regress)} regression(s) found" if regress else "no regression"), "error" if regress else "ok", "score")
        else:
            ctx.emit("drift", "No earlier passing scorecard for this target - this run becomes the baseline", "warn", "score")
    if regress:
        card["status"] = "FAIL"
        card["reasons"].insert(0, {"param": "regression", "critical": True,
                                   "text": f"Regression vs certified v{baseline.get('version')}: " + "; ".join(
                                       f"{r['name']} {r['before']} -> {r['after']}" for r in regress)})
    gtxt = ", ".join(f"{target_catalog_group(g)} {s}" for g, s in card["groups"].items())
    ctx.emit("scorecard", f"Overall score {card['score']}/100 ({gtxt})", "ok", "score")
    gate_ok = card["status"] == "PASS"
    ctx.emit("gate", f"Status {card['status']}" + (": " + "; ".join(r["text"] for r in card["reasons"][:3]) if card["reasons"] else ": every rule met"),
             "ok" if gate_ok else ("warn" if card["status"] == "WARN" else "error"), "score")
    recommendations = build_recommendations(
        card["params"],
        card.get("card_scores") or [],
        status=card["status"],
        score=card["score"],
        jurisdiction=tt.get("jurisdiction", "GLOBAL"),
        sector=tt.get("sector", "general"),
        target_name=target.name,
        type_id=target.type_id,
        previous_cert=previous_cert,
        iteration_number=iteration_number,
    )
    rs = recommendations["summary"]
    ctx.emit(
        "scorecard",
        f"Audit recommendations generated: {rs['total_recommendations']} action(s) "
        f"({rs['p0_blockers']} P0 regulatory blocker(s), {rs['p1_critical']} P1 critical, {rs['p2_improvements']} P2) · "
        f"Readiness: {recommendations['readiness']}",
        "ok" if gate_ok else "warn",
        "score",
    )
    measured_ids = [p["id"] for p in card["params"] if p["value"] is not None]
    pack = seal({
        "certificate_id": ctx.cert_id, "mode": mode, "simulated": not live, "issued_at": datetime.now(timezone.utc).isoformat(),
        "tenant": {k: tenant.get(k) for k in ("id", "name", "isolation", "region")},
        "target": {"id": target.id, "name": target.name, "version": target.version, "type": f"{tt['id']} {tt['name']}",
                   "category": f"{cat['id']} {cat['name']}", "endpoint": target.endpoint, "environment": target.environment,
                   "adapter": target.adapter, "conn": target.conn or tt.get("conn"), "conn_status": target.conn_status},
        "profile": {
            "parameters": len(tt["params"]),
            "critical": crit,
            "overrides": target.overrides,
            "packs": tt["param_packs"],
            "scenario": scenario,
            "jurisdiction": tt.get("jurisdiction", "GLOBAL"),
            "sector": tt.get("sector", "general"),
            "regulatory_weight_pct": tt.get("regulatory_weight_pct", 0.0),
            "card_weights": {c["id"]: c.get("weight_pct", 0.0) for c in tt.get("cards") or []},
        },
        "scorecard": {
            "score": card["score"],
            "status": card["status"],
            "groups": card["groups"],
            "card_scores": card.get("card_scores") or [],
            "reasons": card["reasons"],
        },
        "recommendations": recommendations,
        "parameters": [{k: p.get(k) for k in ("id", "name", "group", "unit", "direction", "threshold", "value", "score", "pass", "critical", "weight", "is_regulatory", "standards", "source", "card_id", "card_title", "card_name", "card_weight_pct", "availability")} for p in card["params"]],
        "measurement": {"items": len(items), "evaluation_route": bool(conn.get("evaluation")),
                        "model_outage": model_outage, "measured": measured_ids, "unmeasured": [p["id"] for p in card["params"] if p["value"] is None]},
        "regression": regress, "baseline_id": baseline.get("id") if baseline else None, "notes": notes, "issued_by": actor,
        "data_hash": "sha256:" + hashlib.sha256(repr(items).encode()).hexdigest()[:16],
    })
    ctx.emit("scribe", f"Scorecard sealed sha256:{pack['integrity']['sha256'][:20]}... stored in {tenant['name']} vault", "ok", "score")
    return {"id": ctx.cert_id, "card": card, "events": ctx.events, "pack": pack, "regression": regress, "type": tt, "category": cat}


def target_catalog_group(g: str) -> str:
    return {"C": "Correct", "R": "Reliable", "F": "Fast", "W": "Worth"}[g]
