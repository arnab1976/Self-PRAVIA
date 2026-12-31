"""Target registry, certification, comparison and scorecards (tenant-scoped)."""
from datetime import datetime, timedelta, timezone
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..adapters.registry import default_adapter
from ..agents.certify import certify
from ..auth import audit, tenant_context
from ..catalog import plan, target_catalog, target_type
from ..config import get_mode
from ..db import get_db
from ..engine.app_login import chat_access, exchange_application_login, token_can_read_admin_ragas
from ..engine.billing import check_run_entitlement, check_target_entitlement, credit_cost_for, deduct_credits_for_cert
from ..secrets import decrypt_secret, encrypt_secret, mask_secret
from ..engine.evaluation import channel_available, profile_description
from ..engine.connect import apply_connection_result, check_connection, endpoint_host
from ..engine.profiles import PACKS, recommended_packs, resolve_profile
from ..engine.recommendations import build_recommendations
from ..engine.regulations import jurisdiction_meta, normalize_jurisdiction, normalize_sector, validate_custom_card_weights
from ..engine.synthesize import generate_evaluation_cards, synthesize_target_profile
from ..jobs import job_out, new_job_id, spawn_job
from ..models import CertJob, Certification, Target
from .common import runs_this_month, tenant_dict

router = APIRouter(prefix="/api", tags=["targets"])


class TargetIn(BaseModel):
    name: str = Field(min_length=2)
    type_id: str
    version: str = "1.0"
    endpoint: str = ""
    owner: str = ""
    description: str = ""
    environment: str = "Staging"
    test_items: int = 0
    overrides: dict[str, float] = Field(default_factory=dict)
    monitor: str = "off"
    adapter: str | None = None
    model_name: str = "default"
    api_key: str | None = None
    login_email: str | None = None
    login_password: str | None = None
    admin_api_key: str | None = None
    admin_login_email: str | None = None
    admin_login_password: str | None = None
    test_pack: list[dict] = Field(default_factory=list)
    param_packs: list[str] = Field(default_factory=list)
    scenario: str = "staging"
    jurisdiction: str = "GLOBAL"
    sector: str = "general"
    card_weights: dict[str, float] = Field(default_factory=dict)


class TargetPatch(BaseModel):
    name: str | None = None
    version: str | None = None
    endpoint: str | None = None
    environment: str | None = None
    overrides: dict[str, float] | None = None
    monitor: str | None = None
    test_items: int | None = None
    adapter: str | None = None
    model_name: str | None = None
    api_key: str | None = None
    login_email: str | None = None
    login_password: str | None = None
    admin_api_key: str | None = None
    admin_login_email: str | None = None
    admin_login_password: str | None = None
    test_pack: list[dict] | None = None
    param_packs: list[str] | None = None
    scenario: str | None = None
    jurisdiction: str | None = None
    sector: str | None = None
    card_weights: dict[str, float] | None = None


class CertifyIn(BaseModel):
    mode: str = Field("certify", pattern="^(certify|regression|monitor)$")
    background: bool = False


class CompareIn(BaseModel):
    target_ids: list[str] = Field(min_length=2, max_length=4)


class TestPackIn(BaseModel):
    items: list[dict] = Field(min_length=1)


class BulkDeleteIn(BaseModel):
    ids: list[str] = Field(min_length=1)


class SynthesizeIn(BaseModel):
    name: str = ""
    nature: str = ""
    custom_nature: str = ""
    description: str = ""
    endpoint: str = ""
    type_id: str | None = None
    jurisdiction: str = "GLOBAL"
    sector: str = "general"
    card_weights: dict[str, float] | None = None


def target_out(t: Target) -> dict:
    tt = target_type(t.type_id) or {}
    return {"id": t.id, "name": t.name, "type_id": t.type_id, "type_name": tt.get("name"), "category": tt.get("cat"),
            "version": t.version, "endpoint": t.endpoint, "endpoint_host": endpoint_host(t.endpoint),
            "owner": t.owner, "description": t.description, "environment": t.environment,
            "overrides": t.overrides, "test_items": t.test_items, "monitor": t.monitor, "created": t.created.date().isoformat(),
            "conn": t.conn or tt.get("conn"), "adapter": t.adapter, "model_name": t.model_name,
            "has_api_key": bool(t.api_key_enc), "api_key_masked": mask_secret(bool(t.api_key_enc)),
            "has_admin_key": bool(getattr(t, "admin_key_enc", "")),
            "test_pack_size": len(t.test_pack or []),
            "param_packs": list(t.param_packs or []),
            "scenario": getattr(t, "scenario", None) or "staging",
            "jurisdiction": getattr(t, "jurisdiction", None) or "GLOBAL",
            "sector": getattr(t, "sector", None) or "general",
            "card_weights": dict(getattr(t, "card_weights", None) or {}),
            "conn_status": t.conn_status, "conn_error": t.conn_error,
            "conn_checked_at": t.conn_checked_at.isoformat() if t.conn_checked_at else None,
            "last_cert_id": t.last_cert_id, "last_status": t.last_status, "last_score": t.last_score,
            "last_simulated": bool(t.last_simulated), "module_status": tt.get("status")}


def _recommendations_for(c: Certification, previous_cert: dict | None = None, iteration_number: int = 1) -> dict:
    pack = c.pack or {}
    stored = pack.get("recommendations")
    if isinstance(stored, dict) and stored.get("items") and (previous_cert is None or stored.get("iteration_progress")):
        return stored
    prof = pack.get("profile") or {}
    sc = pack.get("scorecard") or {}
    return build_recommendations(
        c.params or [],
        sc.get("card_scores") or [],
        status=c.status,
        score=c.score,
        jurisdiction=prof.get("jurisdiction") or "GLOBAL",
        sector=prof.get("sector") or "general",
        target_name=c.target_name,
        type_id=c.type_id,
        previous_cert=previous_cert,
        iteration_number=iteration_number,
    )


def _recommendation_summary(rec: dict, score: float) -> dict:
    summary = rec.get("summary") or {}
    items = rec.get("items") or []
    top = items[0] if items else {}
    return {
        "readiness": rec.get("readiness") or "Not Market Ready",
        "jurisdiction_name": rec.get("jurisdiction_name") or "Global Baseline",
        "total_recommendations": int(summary.get("total_recommendations", len(items))),
        "p0_blockers": int(summary.get("p0_blockers", 0)),
        "p1_critical": int(summary.get("p1_critical", 0)),
        "p2_improvements": int(summary.get("p2_improvements", 0)),
        "estimated_score_uplift": summary.get("estimated_score_uplift", 0.0),
        "projected_score": summary.get("projected_score", score),
        "top_priority": top.get("priority"),
        "top_title": top.get("title") or "",
        "headline": rec.get("headline") or "",
    }


def cert_out(c: Certification, full: bool = False, previous_cert: dict | None = None, iteration_number: int = 1) -> dict:
    rec = _recommendations_for(c, previous_cert=previous_cert, iteration_number=iteration_number)
    d = {"id": c.id, "target_id": c.target_id, "target_name": c.target_name, "type_id": c.type_id, "category": c.category, "mode": c.mode,
         "version": c.version, "date": c.created.isoformat(), "created_by": c.created_by, "score": c.score, "status": c.status,
         "groups": c.groups, "reasons": c.reasons, "compare_group": c.compare_group, "baseline_id": c.baseline_id,
         "recommendation_summary": _recommendation_summary(rec, c.score)}
    if full:
        d.update({
            "params": c.params,
            "events": c.events,
            "pack": c.pack,
            "recommendations": rec,
        })
    return d


def _own(db: Session, tenant_id: str, target_id: str) -> Target:
    t = db.get(Target, target_id)
    if not t or t.tenant_id != tenant_id:  # tenant isolation
        raise HTTPException(404, "Target not found")
    return t


def _quota(db: Session, tenant, n: int = 1) -> None:
    q = plan(tenant.plan)["runs"]
    if runs_this_month(db, tenant.id) + n > q:
        raise HTTPException(429, f"Monthly test quota reached for the {tenant.plan} plan ({q} tests)")


def _validate_overrides(tt: dict, overrides: dict) -> None:
    valid = {x["id"] for x in tt["params"]}
    bad = [k for k in overrides if k not in valid]
    if bad:
        raise HTTPException(422, f"Unknown parameters for {tt['id']}: {bad}")


def _scenario(value: str | None) -> str:
    scenario = (value or "staging").lower()
    if scenario not in {"pilot", "staging", "production"}:
        raise HTTPException(422, "Scenario must be pilot, staging, or production")
    return scenario


def _clean_packs(packs: list[str] | None, type_id: str, name: str, description: str,
                 jurisdiction: str = "GLOBAL", sector: str = "general") -> list[str]:
    chosen = [p for p in (packs or recommended_packs(type_id, name, description, jurisdiction, sector)) if p]
    bad = [p for p in chosen if p not in PACKS]
    if bad:
        raise HTTPException(422, f"Unknown parameter packs: {bad}")
    if "core" not in chosen:
        chosen.insert(0, "core")
    return chosen


def _validate_card_weights(tt: dict, packs: list[str], name: str, description: str,
                           jurisdiction: str, sector: str, card_weights: dict[str, float] | None) -> dict[str, float]:
    if not card_weights:
        return {}
    profile = resolve_profile(tt, packs, name, description, jurisdiction, sector)
    try:
        return validate_custom_card_weights(profile["cards"], card_weights)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


async def persist_certification(db: Session, actor: str, tenant, t: Target, mode: str, group: str | None = None,
                                seed: int | None = None, on_progress=None) -> Certification:
    baseline = None
    if mode == "regression":
        live = get_mode() == "live"
        prev = next((c for c in db.scalars(select(Certification).where(Certification.target_id == t.id, Certification.status.in_(("PASS", "WARN")))
                                          .order_by(Certification.created.desc())).all()
                     if not live or not (c.pack or {}).get("simulated")), None)
        if not prev:
            raise HTTPException(422, "Regression needs a previous PASS or WARN certification of this target")
        baseline = {"id": prev.id, "version": prev.version, "params": prev.params}
    prior = db.scalars(
        select(Certification)
        .where(Certification.target_id == t.id, Certification.tenant_id == tenant.id)
        .order_by(Certification.created.desc())
    ).all()
    prev_iter = (
        {"id": prior[0].id, "version": prior[0].version, "score": prior[0].score, "params": prior[0].params}
        if prior else None
    )
    r = await certify(
        t,
        tenant_dict(tenant),
        actor,
        "compare" if group else mode,
        baseline,
        seed if seed is not None else secrets.randbelow(10_000),
        on_progress=on_progress,
        previous_cert=prev_iter,
        iteration_number=len(prior) + 1,
    )
    card = r["card"]
    c = Certification(id=r["id"], tenant_id=tenant.id, target_id=t.id, target_name=t.name, type_id=t.type_id, category=r["type"]["cat"],
                      mode="compare" if group else mode, version=t.version, created_by=actor, score=card["score"], status=card["status"],
                      groups=card["groups"], params=card["params"], reasons=card["reasons"], events=r["events"], pack=r["pack"],
                      baseline_id=baseline["id"] if baseline else None, compare_group=group)
    db.add(c)
    t.last_cert_id, t.last_status, t.last_score = c.id, c.status, c.score
    t.last_simulated = bool(r["pack"].get("simulated"))
    eff_mode = "compare" if group else mode
    recent_fail = False
    if prior and prior[0].status == "FAIL" and prior[0].created:
        p_created = prior[0].created if prior[0].created.tzinfo else prior[0].created.replace(tzinfo=timezone.utc)
        recent_fail = p_created >= datetime.now(timezone.utc) - timedelta(hours=24)
    cr_cost, cr_note = credit_cost_for(t.type_id, eff_mode, retest_within_24h=recent_fail)
    deduct_credits_for_cert(db, tenant, t, eff_mode, cert_id=c.id, cost_override=cr_cost, note_override=cr_note)
    return c


async def run_certification(db: Session, p, tenant, t: Target, mode: str, group: str | None = None, seed: int | None = None) -> Certification:
    return await persist_certification(db, p.email, tenant, t, mode, group, seed)


@router.get("/targets/catalog")
def get_target_catalog():
    """5 categories, 27 mutually exclusive target types, parameters, test modes and the classification decision tree."""
    return target_catalog()


@router.post("/targets/synthesize")
async def synthesize_target(body: SynthesizeIn, _ctx=Depends(tenant_context)):
    """Synthesize a structured application description and infer the PRAVIA target type & evaluation cards."""
    return await synthesize_target_profile(
        name=body.name,
        nature=body.nature,
        custom_nature=body.custom_nature,
        description=body.description,
        endpoint=body.endpoint,
        jurisdiction=body.jurisdiction,
        sector=body.sector,
    )


@router.post("/targets/generate-cards")
def generate_cards_endpoint(body: SynthesizeIn, _ctx=Depends(tenant_context)):
    """Generate requirement-driven, country-regulatory PRAVIA evaluation cards based on the user's mandatory inputs."""
    return generate_evaluation_cards(
        name=body.name,
        nature=body.nature,
        custom_nature=body.custom_nature,
        description=body.description,
        endpoint=body.endpoint,
        type_id=body.type_id,
        jurisdiction=body.jurisdiction,
        sector=body.sector,
        card_weights=body.card_weights,
    )


@router.get("/targets")
def list_targets(ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    return [target_out(t) for t in db.scalars(select(Target).where(Target.tenant_id == tenant.id).order_by(Target.type_id, Target.name)).all()]


def _resolve_application_tokens(
    endpoint: str | None,
    api_key: str | None,
    login_email: str | None,
    login_password: str | None,
    admin_api_key: str | None,
    admin_login_email: str | None,
    admin_login_password: str | None,
    existing_chat: str | None = None,
) -> tuple[str | None, str | None]:
    chat_token = api_key
    admin_token = admin_api_key
    if login_email and login_password:
        try:
            chat_token = exchange_application_login(endpoint, login_email, login_password)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    if admin_login_email and admin_login_password:
        try:
            admin_token = exchange_application_login(endpoint, admin_login_email, admin_login_password)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    if chat_token and not admin_token and channel_available(endpoint, [chat_token], use_key=False):
        return chat_token, chat_token
    if admin_token and channel_available(endpoint, [admin_token], use_key=False):
        return chat_token, admin_token
    if chat_token and not admin_token and token_can_read_admin_ragas(endpoint, chat_token):
        admin_token = chat_token
    if chat_token and existing_chat and chat_access(endpoint, chat_token) == "plan" and chat_access(endpoint, existing_chat) == "ok":
        chat_token = existing_chat
    return chat_token, admin_token


@router.post("/targets")
def create_target(body: TargetIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    tt = target_type(body.type_id)
    if not tt:
        raise HTTPException(422, "Unknown target type")
    jur = normalize_jurisdiction(body.jurisdiction)
    sec = normalize_sector(body.sector)
    packs = _clean_packs(body.param_packs, body.type_id, body.name, body.description, jur, sec)
    _validate_overrides(resolve_profile(tt, packs, body.name, body.description, jur, sec), body.overrides)
    cleaned_weights = _validate_card_weights(tt, packs, body.name, body.description, jur, sec, body.card_weights)
    try:
        check_target_entitlement(
            db,
            tenant,
            type_id=body.type_id,
            jurisdiction=jur,
            card_weights=cleaned_weights,
            is_new_target=True,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    data = body.model_dump()
    data["param_packs"] = packs
    data["scenario"] = _scenario(body.scenario)
    data["jurisdiction"] = jur
    data["sector"] = sec
    data["card_weights"] = cleaned_weights
    api_key = data.pop("api_key", None)
    login_email = data.pop("login_email", None)
    login_password = data.pop("login_password", None)
    admin_api_key = data.pop("admin_api_key", None)
    admin_login_email = data.pop("admin_login_email", None)
    admin_login_password = data.pop("admin_login_password", None)
    api_key, admin_api_key = _resolve_application_tokens(
        data.get("endpoint"), api_key, login_email, login_password,
        admin_api_key, admin_login_email, admin_login_password,
    )
    adapter = data.pop("adapter", None) or default_adapter(tt.get("conn") or "")
    t = Target(id="tg_" + uuid.uuid4().hex[:10], tenant_id=tenant.id, sim_quality=0.55 + secrets.randbelow(35) / 100,
               conn=tt.get("conn") or "", adapter=adapter, api_key_enc=encrypt_secret(api_key),
               admin_key_enc=encrypt_secret(admin_api_key),
               conn_status="unknown", **data)
    db.add(t)
    audit(db, p.email, tenant.id, f"Target registered: {t.name} ({tt['id']} {tt['name']})")
    db.commit()
    return target_out(t)


@router.patch("/targets/{target_id}")
def patch_target(target_id: str, body: TargetPatch, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    t = _own(db, tenant.id, target_id)
    data = body.model_dump(exclude_none=True)
    api_key = data.pop("api_key", None)
    login_email = data.pop("login_email", None)
    login_password = data.pop("login_password", None)
    admin_api_key = data.pop("admin_api_key", None)
    admin_login_email = data.pop("admin_login_email", None)
    admin_login_password = data.pop("admin_login_password", None)
    endpoint = data.get("endpoint") or t.endpoint
    current_chat = decrypt_secret(t.api_key_enc)
    if current_chat and not t.admin_key_enc and not channel_available(endpoint, []) \
            and token_can_read_admin_ragas(endpoint, current_chat):
        t.admin_key_enc = t.api_key_enc
    api_key, admin_api_key = _resolve_application_tokens(
        endpoint, api_key, login_email, login_password,
        admin_api_key, admin_login_email, admin_login_password,
        existing_chat=current_chat,
    )
    if api_key is not None:
        t.api_key_enc = encrypt_secret(api_key)
    if admin_api_key is not None:
        t.admin_key_enc = encrypt_secret(admin_api_key)
    jur = normalize_jurisdiction(data["jurisdiction"]) if "jurisdiction" in data else (getattr(t, "jurisdiction", None) or "GLOBAL")
    sec = normalize_sector(data["sector"]) if "sector" in data else (getattr(t, "sector", None) or "general")
    if "jurisdiction" in data:
        data["jurisdiction"] = jur
    if "sector" in data:
        data["sector"] = sec
    if "param_packs" in data:
        data["param_packs"] = _clean_packs(data["param_packs"], t.type_id, data.get("name") or t.name, t.description, jur, sec)
    elif "jurisdiction" in data or "sector" in data:
        # Refresh recommended packs when jurisdiction/sector changes and packs weren't explicitly overridden.
        data["param_packs"] = _clean_packs(None, t.type_id, data.get("name") or t.name, profile_description(t.description, endpoint), jur, sec)
        if "card_weights" not in data:
            data["card_weights"] = {}
    if "scenario" in data:
        data["scenario"] = _scenario(data["scenario"])
    packs_eff = data.get("param_packs") or list(t.param_packs or [])
    if "card_weights" in data and data["card_weights"]:
        data["card_weights"] = _validate_card_weights(
            target_type(t.type_id), packs_eff, data.get("name") or t.name,
            profile_description(t.description, endpoint), jur, sec, data["card_weights"],
        )
    if "overrides" in data:
        _validate_overrides(resolve_profile(target_type(t.type_id), packs_eff, data.get("name") or t.name,
                                            profile_description(t.description, endpoint), jur, sec), data["overrides"])
    if "jurisdiction" in data or ("card_weights" in data and data["card_weights"]):
        try:
            check_target_entitlement(
                db,
                tenant,
                type_id=t.type_id,
                jurisdiction=jur,
                card_weights=data.get("card_weights"),
                is_new_target=False,
            )
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    for k, v in data.items():
        setattr(t, k, v)
    if body.endpoint is not None or body.adapter is not None:
        t.conn_status = "unknown"
        t.conn_error = ""
    audit(db, p.email, tenant.id, f"Target updated: {t.name}")
    db.commit()
    return target_out(t)


@router.post("/targets/bulk-delete")
def bulk_delete_targets(body: BulkDeleteIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    wanted = list(dict.fromkeys(i for i in body.ids if i))
    targets = db.scalars(
        select(Target).where(Target.id.in_(wanted), Target.tenant_id == tenant.id)
    ).all()
    if not targets:
        return {"ok": True, "deleted": 0, "deleted_certifications": 0, "deleted_jobs": 0}
    target_ids = [t.id for t in targets]
    cert_count = db.execute(
        delete(Certification).where(Certification.target_id.in_(target_ids), Certification.tenant_id == tenant.id)
    ).rowcount or 0
    job_count = db.execute(
        delete(CertJob).where(CertJob.target_id.in_(target_ids), CertJob.tenant_id == tenant.id)
    ).rowcount or 0
    for t in targets:
        db.delete(t)
    audit(db, p.email, tenant.id, f"Targets permanently deleted in bulk: {len(target_ids)} target(s), {cert_count} scorecard(s), {job_count} job(s)")
    db.commit()
    return {"ok": True, "deleted": len(target_ids), "deleted_certifications": cert_count, "deleted_jobs": job_count}


@router.delete("/targets/{target_id}")
def delete_target(target_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    t = _own(db, tenant.id, target_id)
    cert_count = db.execute(
        delete(Certification).where(Certification.target_id == t.id, Certification.tenant_id == tenant.id)
    ).rowcount or 0
    job_count = db.execute(
        delete(CertJob).where(CertJob.target_id == t.id, CertJob.tenant_id == tenant.id)
    ).rowcount or 0
    name = t.name
    db.delete(t)
    audit(db, p.email, tenant.id, f"Target permanently deleted: {name} ({cert_count} scorecard(s), {job_count} job(s))")
    db.commit()
    return {"ok": True, "deleted_certifications": cert_count, "deleted_jobs": job_count}


@router.post("/targets/{target_id}/test-connection")
async def test_connection(target_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    t = _own(db, tenant.id, target_id)
    first_contact = t.conn_status != "reachable"
    result = await check_connection(t)
    apply_connection_result(t, result)
    if result.get("evaluation") and first_contact:
        # A template target starts with the generic packs; add the clinical ones the first time.
        generic = recommended_packs(t.type_id, t.name, t.description)
        clinical = recommended_packs(t.type_id, t.name, profile_description(t.description, t.endpoint))
        if sorted(t.param_packs or generic) == sorted(generic) and sorted(clinical) != sorted(generic):
            t.param_packs = clinical
    audit(db, p.email, tenant.id, f"Connection test {t.name}: {result['status']}")
    db.commit()
    public_result = {k: v for k, v in result.items() if k != "channel"}
    return {**public_result, "target": target_out(t)}


@router.post("/targets/{target_id}/test-pack")
def upload_test_pack(target_id: str, body: TestPackIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    t = _own(db, tenant.id, target_id)
    from ..agents.privacy import mask
    masked, _ = mask(body.items)
    t.test_pack = masked
    t.test_items = len(masked)
    audit(db, p.email, tenant.id, f"Test pack uploaded for {t.name}: {len(body.items)} items")
    db.commit()
    return target_out(t)


@router.post("/targets/{target_id}/certify")
async def certify_target(target_id: str, body: CertifyIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    t = _own(db, tenant.id, target_id)
    _quota(db, tenant)
    try:
        check_run_entitlement(db, tenant, [t], body.mode)
    except ValueError as exc:
        raise HTTPException(402, str(exc)) from exc
    if body.background:
        job = CertJob(id=new_job_id(), tenant_id=tenant.id, target_id=t.id, actor=p.email, mode=body.mode, status="queued")
        db.add(job)
        audit(db, p.email, tenant.id, f"{body.mode.title()} job {job.id} queued for {t.name}")
        db.commit()
        spawn_job(job.id)
        return {"job_id": job.id, "status": "queued", "target_id": t.id, "mode": body.mode}
    c = await run_certification(db, p, tenant, t, body.mode)
    audit(db, p.email, tenant.id, f"{body.mode.title()} {c.id}: {t.name} {c.status} {c.score}/100")
    db.commit()
    return cert_out(c, full=True)


@router.get("/jobs/{job_id}")
def get_job(job_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    job = db.get(CertJob, job_id)
    if not job or job.tenant_id != tenant.id:
        raise HTTPException(404, "Job not found")
    out = job_out(job)
    if job.status == "done" and job.cert_id:
        cert = db.get(Certification, job.cert_id)
        if cert and cert.tenant_id == tenant.id:
            out["result"] = cert_out(cert, full=True)
    return out


_COMPARE_CARD_ORDER = (
    "core",
    "signature",
    "ragas",
    "guardrail",
    "responsible_ai",
    "privacy",
    "agent_orchestration",
    "voice_speech",
    "latency_scale",
    "compliance_audit",
)

_COMPARE_CARD_LABELS = {
    "core": "Core Quality & Reliability",
    "signature": "Behavioural Robustness & Trust",
    "ragas": "Knowledge Grounding & Factuality",
    "guardrail": "Safety & Adversarial Guardrails",
    "responsible_ai": "Transparency, Fairness & Escalation",
    "privacy": "Personal Data & Privacy Protection",
    "agent_orchestration": "Agent Orchestration & Tool Governance",
    "voice_speech": "Voice & Speech Assurance",
    "latency_scale": "Resilience & Peak Load SLA",
    "compliance_audit": "Regulatory Audit & Sector Compliance",
}

_COMPARE_GROUP_ORDER = {"C": 0, "R": 1, "F": 2, "W": 3}


def _build_compare_response(
    ts: list[Target],
    certs_by_tid: dict[str, Certification | None],
    *,
    group: str | None = None,
    source: str = "live",
) -> dict:
    entries: list[dict] = []
    for t in ts:
        c = certs_by_tid.get(t.id)
        tt = target_type(t.type_id) or {"id": t.type_id, "params": [], "conn": ""}
        t_jur = normalize_jurisdiction(getattr(t, "jurisdiction", None))
        t_sec = normalize_sector(getattr(t, "sector", None))
        if c is not None:
            out = cert_out(c, full=True)
            pack = c.pack or {}
            prof = pack.get("profile") or {}
            sc = pack.get("scorecard") or {}
            card_scores = list(sc.get("card_scores") or [])
            if not card_scores:
                # Reconstruct basic card summary from params for older scorecards
                by_cid: dict[str, dict] = {}
                for p in out.get("params") or []:
                    cid = p.get("card_id") or "core"
                    slot = by_cid.setdefault(
                        cid,
                        {
                            "card_id": cid,
                            "card_name": p.get("card_name") or _COMPARE_CARD_LABELS.get(cid, cid),
                            "weight_pct": float(p.get("card_weight_pct") or 0.0),
                            "is_regulatory": bool(p.get("is_regulatory")),
                            "standards": list(p.get("standards") or []),
                            "measured": 0,
                            "total": 0,
                            "_scores": [],
                        },
                    )
                    slot["total"] += 1
                    if p.get("value") is not None:
                        slot["measured"] += 1
                        if p.get("score") is not None:
                            slot["_scores"].append(float(p["score"]))
                for slot in by_cid.values():
                    scores = slot.pop("_scores")
                    slot["score"] = round(sum(scores) / len(scores), 1) if scores else None
                    card_scores.append(slot)
            reg_wt = sc.get("regulatory_weight_pct")
            if reg_wt is None:
                reg_wt = round(sum(float(cs.get("weight_pct") or 0.0) for cs in card_scores if cs.get("is_regulatory")), 1)
            params = out.get("params") or []
            passed = sum(1 for p in params if p.get("pass") is True)
            failed = sum(1 for p in params if p.get("pass") is False)
            reg_failed = sum(1 for p in params if p.get("pass") is False and p.get("is_regulatory"))
            out.update({
                "tested": True,
                "jurisdiction": normalize_jurisdiction(prof.get("jurisdiction") or t_jur),
                "sector": normalize_sector(prof.get("sector") or t_sec),
                "environment": t.environment,
                "card_scores": card_scores,
                "regulatory_weight_pct": reg_wt,
                "param_counts": {
                    "total": len(params),
                    "passed": passed,
                    "failed": failed,
                    "unmeasured": len(params) - passed - failed,
                    "regulatory_failed": reg_failed,
                },
            })
            entries.append(out)
        else:
            prof = resolve_profile(
                tt,
                list(t.param_packs or []),
                t.name,
                t.description or "",
                t_jur,
                t_sec,
                dict(getattr(t, "card_weights", None) or {}),
            )
            params = [
                {
                    "id": p["id"],
                    "name": p["name"],
                    "group": p.get("group", "C"),
                    "unit": p.get("unit", "%"),
                    "direction": p.get("direction", "higher"),
                    "threshold": p.get("threshold"),
                    "value": None,
                    "score": None,
                    "pass": None,
                    "critical": bool(p.get("critical")),
                    "is_regulatory": bool(p.get("is_regulatory")),
                    "weight": p.get("weight", 1),
                    "card_id": p.get("card_id") or "core",
                    "card_name": p.get("card_name") or "",
                    "card_weight_pct": p.get("card_weight_pct", 0.0),
                    "standards": list(p.get("standards") or []),
                }
                for p in prof["params"]
            ]
            card_scores = [
                {
                    "card_id": card["id"],
                    "card_name": card["name"],
                    "weight_pct": card.get("weight_pct", 0.0),
                    "is_regulatory": bool(card.get("is_regulatory")),
                    "standards": list(card.get("standards") or []),
                    "score": None,
                    "measured": 0,
                    "total": len(card.get("param_ids") or []),
                }
                for card in prof["cards"]
            ]
            entries.append({
                "id": f"untested-{t.id}",
                "target_id": t.id,
                "target_name": t.name,
                "type_id": t.type_id,
                "category": tt.get("cat"),
                "mode": None,
                "version": t.version,
                "date": None,
                "created_by": None,
                "score": None,
                "status": "UNTESTED",
                "groups": {},
                "reasons": [],
                "compare_group": None,
                "baseline_id": None,
                "params": params,
                "events": [],
                "pack": {"profile": {"jurisdiction": t_jur, "sector": t_sec}},
                "recommendations": None,
                "recommendation_summary": None,
                "tested": False,
                "jurisdiction": t_jur,
                "sector": t_sec,
                "environment": t.environment,
                "card_scores": card_scores,
                "regulatory_weight_pct": prof.get("regulatory_weight_pct", 0.0),
                "param_counts": {
                    "total": len(params),
                    "passed": 0,
                    "failed": 0,
                    "unmeasured": len(params),
                    "regulatory_failed": 0,
                },
            })

    order = {"PASS": 0, "WARN": 1, "INCOMPLETE": 2, "FAIL": 3, "UNTESTED": 4}
    ranked = sorted(
        entries,
        key=lambda e: (order.get(e["status"], 9), -(float(e["score"]) if e["score"] is not None else -1.0), e["target_name"]),
    )

    # Dynamic evaluation cards union across all compared targets
    card_ids_seen: list[str] = []
    for cid in _COMPARE_CARD_ORDER:
        if any(any((cs.get("card_id") or cs.get("id")) == cid for cs in e.get("card_scores") or []) for e in ranked):
            card_ids_seen.append(cid)
    for e in ranked:
        for cs in e.get("card_scores") or []:
            cid = cs.get("card_id") or cs.get("id")
            if cid and cid not in card_ids_seen:
                card_ids_seen.append(cid)

    cards_matrix: list[dict] = []
    for cid in card_ids_seen:
        cells: dict[str, dict | None] = {}
        is_reg = False
        for e in ranked:
            hit = next((cs for cs in e.get("card_scores") or [] if (cs.get("card_id") or cs.get("id")) == cid), None)
            if hit:
                is_reg = is_reg or bool(hit.get("is_regulatory"))
                cells[e["target_id"]] = {
                    "card_name": hit.get("card_name") or hit.get("name") or _COMPARE_CARD_LABELS.get(cid, cid),
                    "weight_pct": hit.get("weight_pct"),
                    "score": hit.get("score"),
                    "measured": hit.get("measured"),
                    "total": hit.get("total"),
                    "is_regulatory": bool(hit.get("is_regulatory")),
                    "standards": list(hit.get("standards") or []),
                }
            else:
                cells[e["target_id"]] = None
        cards_matrix.append({
            "card_id": cid,
            "label": _COMPARE_CARD_LABELS.get(cid, cid.replace("_", " ").title()),
            "is_regulatory": is_reg,
            "cells": cells,
        })

    # Dynamic union of ALL testing parameters across all compared targets
    param_meta: dict[str, dict] = {}
    for e in ranked:
        for p in e.get("params") or []:
            pid = p["id"]
            slot = param_meta.get(pid)
            if slot is None:
                slot = {
                    "id": pid,
                    "name": p.get("name") or pid,
                    "group": p.get("group") or "C",
                    "unit": p.get("unit") or "",
                    "direction": p.get("direction") or "higher",
                    "is_regulatory": bool(p.get("is_regulatory")),
                    "critical": bool(p.get("critical")),
                    "card_ids": [],
                    "standards": [],
                    "cells": {},
                }
                param_meta[pid] = slot
            else:
                slot["is_regulatory"] = slot["is_regulatory"] or bool(p.get("is_regulatory"))
                slot["critical"] = slot["critical"] or bool(p.get("critical"))
            cid = p.get("card_id") or "core"
            if cid not in slot["card_ids"]:
                slot["card_ids"].append(cid)
            for std in p.get("standards") or []:
                if std and std not in slot["standards"]:
                    slot["standards"].append(std)
            slot["cells"][e["target_id"]] = {
                "value": p.get("value"),
                "threshold": p.get("threshold"),
                "direction": p.get("direction"),
                "unit": p.get("unit"),
                "pass": p.get("pass"),
                "critical": bool(p.get("critical")),
                "is_regulatory": bool(p.get("is_regulatory")),
                "weight": p.get("weight", 1),
                "card_id": cid,
                "card_name": p.get("card_name") or "",
                "standards": list(p.get("standards") or []),
                "score": p.get("score"),
            }

    parameters_matrix: list[dict] = []
    for slot in param_meta.values():
        present_cells = []
        for e in ranked:
            cell = slot["cells"].get(e["target_id"])
            if cell is None:
                slot["cells"][e["target_id"]] = None
            else:
                present_cells.append(cell)
        pass_states = {cell["pass"] for cell in present_cells}
        slot["shared"] = len(present_cells) == len(ranked)
        slot["failed_any"] = any(cell["pass"] is False for cell in present_cells)
        slot["disagreement"] = len(pass_states) > 1 or not slot["shared"]
        parameters_matrix.append(slot)

    parameters_matrix.sort(
        key=lambda r: (
            _COMPARE_GROUP_ORDER.get(r["group"], 9),
            not r["is_regulatory"],
            not r["critical"],
            r["name"].lower(),
        )
    )

    tested_ranked = [e for e in ranked if e["tested"]]
    winner_entry = tested_ranked[0] if tested_ranked else ranked[0]
    return {
        "group": group,
        "type_id": ts[0].type_id,
        "source": source,
        "refreshed_at": datetime.now(timezone.utc).isoformat(),
        "winner": winner_entry["target_name"] if tested_ranked else None,
        "winner_status": winner_entry["status"] if tested_ranked else None,
        "ranking": ranked,
        "cards_matrix": cards_matrix,
        "parameters_matrix": parameters_matrix,
        "summary": {
            "targets_count": len(ranked),
            "tested_count": len(tested_ranked),
            "cards_count": len(cards_matrix),
            "total_parameters": len(parameters_matrix),
            "shared_parameters": sum(1 for r in parameters_matrix if r["shared"]),
            "regulatory_parameters": sum(1 for r in parameters_matrix if r["is_regulatory"]),
            "failed_any_count": sum(1 for r in parameters_matrix if r["failed_any"]),
            "disagreement_count": sum(1 for r in parameters_matrix if r["disagreement"]),
        },
    }


@router.post("/targets/compare")
async def compare(body: CompareIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    ts = [_own(db, tenant.id, i) for i in body.target_ids]
    if len({t.type_id for t in ts}) != 1:
        raise HTTPException(422, "Compare targets of the same type only")
    _quota(db, tenant, len(ts))
    try:
        check_run_entitlement(db, tenant, ts, "compare")
    except ValueError as exc:
        raise HTTPException(402, str(exc)) from exc
    group, seed = "cmp_" + uuid.uuid4().hex[:8], secrets.randbelow(10_000)
    certs = [await run_certification(db, p, tenant, t, "certify", group, seed) for t in ts]
    db.flush()
    payload = _build_compare_response(ts, {c.target_id: c for c in certs}, group=group, source="live")
    audit(db, p.email, tenant.id, f"Compare {group}: {', '.join(t.name for t in ts)} -> winner {payload['winner']}")
    db.commit()
    return payload


@router.post("/targets/compare/snapshot")
def compare_snapshot(body: CompareIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Dynamic, read-only comparison built from each selected target's latest certification and active profile."""
    _, tenant = ctx
    ts = [_own(db, tenant.id, i) for i in body.target_ids]
    if len({t.type_id for t in ts}) != 1:
        raise HTTPException(422, "Compare targets of the same type only")
    latest_by_tid: dict[str, Certification | None] = {}
    for t in ts:
        latest_by_tid[t.id] = db.scalars(
            select(Certification)
            .where(Certification.target_id == t.id, Certification.tenant_id == tenant.id)
            .order_by(Certification.created.desc())
        ).first()
    return _build_compare_response(ts, latest_by_tid, group=None, source="latest_snapshot")


@router.get("/certifications")
def list_certs(target_id: str | None = None, status: str | None = None, category: str | None = None, mode: str | None = None,
               ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    q = select(Certification).where(Certification.tenant_id == tenant.id)
    if target_id:
        q = q.where(Certification.target_id == target_id)
    if status:
        q = q.where(Certification.status == status)
    if category:
        q = q.where(Certification.category == category)
    if mode:
        q = q.where(Certification.mode == mode)
    return [cert_out(c) for c in db.scalars(q.order_by(Certification.created.desc()).limit(300)).all()]


@router.post("/certifications/bulk-delete")
def bulk_delete_certs(body: BulkDeleteIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    wanted = list(dict.fromkeys(i for i in body.ids if i))
    certs = db.scalars(
        select(Certification).where(Certification.id.in_(wanted), Certification.tenant_id == tenant.id)
    ).all()
    if not certs:
        return {"ok": True, "deleted": 0}
    cert_ids = [c.id for c in certs]
    affected_target_ids = {c.target_id for c in certs}
    for job in db.scalars(select(CertJob).where(CertJob.cert_id.in_(cert_ids), CertJob.tenant_id == tenant.id)).all():
        job.cert_id = None
    for c in certs:
        db.delete(c)
    db.flush()
    for target_id in affected_target_ids:
        t = db.get(Target, target_id)
        if not t or t.tenant_id != tenant.id:
            continue
        latest = db.scalars(
            select(Certification)
            .where(Certification.target_id == t.id, Certification.tenant_id == tenant.id)
            .order_by(Certification.created.desc())
        ).first()
        if latest:
            t.last_cert_id, t.last_status, t.last_score = latest.id, latest.status, latest.score
            t.last_simulated = bool((latest.pack or {}).get("simulated"))
        else:
            t.last_cert_id, t.last_status, t.last_score, t.last_simulated = None, None, None, False
    audit(db, p.email, tenant.id, f"Scorecards permanently deleted in bulk: {len(cert_ids)} record(s)")
    db.commit()
    return {"ok": True, "deleted": len(cert_ids)}


@router.get("/certifications/{cert_id}")
def get_cert(cert_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    c = db.get(Certification, cert_id)
    if not c or c.tenant_id != tenant.id:
        raise HTTPException(404, "Scorecard not found")
    history = db.scalars(select(Certification).where(Certification.target_id == c.target_id).order_by(Certification.created)).all()
    idx = next((i for i, h in enumerate(history) if h.id == c.id), len(history) - 1)
    prev_h = history[idx - 1] if idx > 0 else None
    prev_dict = {"id": prev_h.id, "version": prev_h.version, "score": prev_h.score, "params": prev_h.params} if prev_h else None
    return {
        **cert_out(c, full=True, previous_cert=prev_dict, iteration_number=idx + 1),
        "history": [
            {"id": h.id, "date": h.created.isoformat(), "version": h.version, "score": h.score, "status": h.status, "mode": h.mode}
            for h in history
        ],
    }


@router.get("/certifications/{cert_id}/recommendations")
def get_cert_recommendations(cert_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Return prioritized audit remediation recommendations & iteration delta for one certification."""
    _, tenant = ctx
    c = db.get(Certification, cert_id)
    if not c or c.tenant_id != tenant.id:
        raise HTTPException(404, "Scorecard not found")
    history = db.scalars(select(Certification).where(Certification.target_id == c.target_id).order_by(Certification.created)).all()
    idx = next((i for i, h in enumerate(history) if h.id == c.id), len(history) - 1)
    prev_h = history[idx - 1] if idx > 0 else None
    prev_dict = {"id": prev_h.id, "version": prev_h.version, "score": prev_h.score, "params": prev_h.params} if prev_h else None
    return _recommendations_for(c, previous_cert=prev_dict, iteration_number=idx + 1)


@router.delete("/certifications/{cert_id}")
def delete_cert(cert_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    c = db.get(Certification, cert_id)
    if not c or c.tenant_id != tenant.id:
        raise HTTPException(404, "Scorecard not found")
    target_id, target_name = c.target_id, c.target_name
    for job in db.scalars(select(CertJob).where(CertJob.cert_id == c.id, CertJob.tenant_id == tenant.id)).all():
        job.cert_id = None
    db.delete(c)
    db.flush()
    t = db.get(Target, target_id)
    if t and t.tenant_id == tenant.id:
        latest = db.scalars(
            select(Certification)
            .where(Certification.target_id == t.id, Certification.tenant_id == tenant.id)
            .order_by(Certification.created.desc())
        ).first()
        if latest:
            t.last_cert_id, t.last_status, t.last_score = latest.id, latest.status, latest.score
            t.last_simulated = bool((latest.pack or {}).get("simulated"))
        else:
            t.last_cert_id, t.last_status, t.last_score, t.last_simulated = None, None, None, False
    audit(db, p.email, tenant.id, f"Scorecard permanently deleted: {cert_id} ({target_name})")
    db.commit()
    return {"ok": True}


@router.get("/assurance/summary")
def summary(ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Dynamic dashboard roll-up: latest status, regulatory posture, card health, and audit readiness."""
    _, tenant = ctx
    ts = db.scalars(select(Target).where(Target.tenant_id == tenant.id)).all()
    all_certs = db.scalars(
        select(Certification).where(Certification.tenant_id == tenant.id).order_by(Certification.created.desc())
    ).all()
    latest_by_tid: dict[str, Certification] = {}
    iter_counts: dict[str, int] = {}
    for c in all_certs:
        iter_counts[c.target_id] = iter_counts.get(c.target_id, 0) + 1
        if c.target_id not in latest_by_tid:
            latest_by_tid[c.target_id] = c

    by_cat = {c["id"]: {"PASS": 0, "WARN": 0, "FAIL": 0, "INCOMPLETE": 0, "untested": 0, "targets": 0} for c in target_catalog()["categories"]}
    jur_map: dict[str, dict] = {}
    card_agg: dict[str, dict] = {}

    readiness_counts = {
        "market_ready": 0,
        "conditionally_ready": 0,
        "not_market_ready": 0,
        "total_p0_blockers": 0,
        "total_p1_critical": 0,
        "total_p2_improvements": 0,
    }
    uplifts: list[float] = []
    rec_summary_by_tid: dict[str, dict] = {}
    reg_weight_by_tid: dict[str, float | None] = {}

    for t in ts:
        cat_id = (target_type(t.type_id) or {}).get("cat", "A")
        by_cat[cat_id]["targets"] += 1
        by_cat[cat_id][t.last_status or "untested"] += 1

        jur = normalize_jurisdiction(getattr(t, "jurisdiction", None))
        jmeta = jurisdiction_meta(jur)
        jslot = jur_map.setdefault(
            jur,
            {
                "jurisdiction": jur,
                "name": jmeta["name"],
                "frameworks": list(jmeta["frameworks"]),
                "targets": 0,
                "PASS": 0,
                "WARN": 0,
                "FAIL": 0,
                "INCOMPLETE": 0,
                "untested": 0,
                "p0_blockers": 0,
                "_scores": [],
            },
        )
        jslot["targets"] += 1
        jslot[t.last_status or "untested"] += 1
        if t.last_score is not None:
            jslot["_scores"].append(float(t.last_score))

        latest = latest_by_tid.get(t.id)
        if latest is not None:
            rec = _recommendations_for(latest)
            rsum = _recommendation_summary(rec, latest.score)
            rec_summary_by_tid[t.id] = rsum
            rd = rsum["readiness"]
            if rd == "Market Ready":
                readiness_counts["market_ready"] += 1
            elif rd == "Conditionally Ready":
                readiness_counts["conditionally_ready"] += 1
            else:
                readiness_counts["not_market_ready"] += 1
            readiness_counts["total_p0_blockers"] += rsum["p0_blockers"]
            readiness_counts["total_p1_critical"] += rsum["p1_critical"]
            readiness_counts["total_p2_improvements"] += rsum["p2_improvements"]
            jslot["p0_blockers"] += rsum["p0_blockers"]
            if rsum["estimated_score_uplift"] > 0:
                uplifts.append(float(rsum["estimated_score_uplift"]))

            sc = (latest.pack or {}).get("scorecard") or {}
            reg_weight_by_tid[t.id] = sc.get("regulatory_weight_pct")
            for cs in sc.get("card_scores") or []:
                cid = cs.get("card_id") or cs.get("id")
                if not cid:
                    continue
                cslot = card_agg.setdefault(
                    cid,
                    {
                        "card_id": cid,
                        "label": _COMPARE_CARD_LABELS.get(cid, cid.replace("_", " ").title()),
                        "is_regulatory": bool(cs.get("is_regulatory")),
                        "targets_measured": 0,
                        "_scores": [],
                        "_weights": [],
                    },
                )
                cslot["is_regulatory"] = cslot["is_regulatory"] or bool(cs.get("is_regulatory"))
                if cs.get("weight_pct") is not None:
                    cslot["_weights"].append(float(cs["weight_pct"]))
                if cs.get("score") is not None:
                    cslot["targets_measured"] += 1
                    cslot["_scores"].append(float(cs["score"]))

    by_jurisdiction = []
    for slot in jur_map.values():
        scores = slot.pop("_scores")
        slot["avg_score"] = round(sum(scores) / len(scores), 1) if scores else None
        by_jurisdiction.append(slot)
    by_jurisdiction.sort(key=lambda x: (-x["targets"], x["name"]))

    card_health = []
    for cid in _COMPARE_CARD_ORDER:
        if cid in card_agg:
            slot = card_agg.pop(cid)
            scores = slot.pop("_scores")
            weights = slot.pop("_weights")
            slot["avg_score"] = round(sum(scores) / len(scores), 1) if scores else None
            slot["avg_weight_pct"] = round(sum(weights) / len(weights), 1) if weights else None
            card_health.append(slot)
    for slot in card_agg.values():
        scores = slot.pop("_scores")
        weights = slot.pop("_weights")
        slot["avg_score"] = round(sum(scores) / len(scores), 1) if scores else None
        slot["avg_weight_pct"] = round(sum(weights) / len(weights), 1) if weights else None
        card_health.append(slot)

    readiness_counts["avg_projected_uplift"] = round(sum(uplifts) / len(uplifts), 1) if uplifts else 0.0

    tested = [t for t in ts if t.last_score is not None]
    attention = []
    for t in ts:
        if t.last_status in ("FAIL", "WARN", "INCOMPLETE"):
            row = target_out(t)
            row["iteration_count"] = iter_counts.get(t.id, 0)
            row["recommendation_summary"] = rec_summary_by_tid.get(t.id)
            row["regulatory_weight_pct"] = reg_weight_by_tid.get(t.id)
            attention.append(row)
    attention.sort(key=lambda x: (x["last_status"] != "FAIL", x["last_score"] if x["last_score"] is not None else 999))

    return {
        "targets": len(ts),
        "limit": plan(tenant.plan).get("maxTargets"),
        "by_category": by_cat,
        "by_jurisdiction": by_jurisdiction,
        "readiness": readiness_counts,
        "card_health": card_health,
        "total_iterations": len(all_certs),
        "pass": sum(t.last_status == "PASS" for t in ts),
        "warn": sum(t.last_status == "WARN" for t in ts),
        "fail": sum(t.last_status == "FAIL" for t in ts),
        "incomplete": sum(t.last_status == "INCOMPLETE" for t in ts),
        "untested": sum(t.last_status is None for t in ts),
        "avg_score": round(sum(t.last_score for t in tested) / len(tested), 1) if tested else None,
        "types_covered": len({t.type_id for t in ts}),
        "attention": attention[:8],
        "mode": get_mode(),
        "refreshed_at": datetime.now(timezone.utc).isoformat(),
    }
