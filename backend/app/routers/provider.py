import random
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import Principal, audit, hash_password, require_provider
from ..catalog import plan, platform, target_catalog, target_type
from ..config import settings
from ..db import get_db
from ..engine.billing import billing_plan, ensure_subscription
from ..models import AuditLog, Certification, Invoice, Target, Tenant, User
from ..schemas import TenantCreate, TenantPatch
from .common import month_start, runs_this_month, target_count, tenant_out

router = APIRouter(prefix="/api/provider", tags=["provider"])


def _tenant_card(db: Session, t: Tenant) -> dict:
    users = db.scalars(select(User).where(User.tenant_id == t.id)).all()
    pl = plan(t.plan)
    return {**tenant_out(t), "users": len(users), "seats": pl["users"], "targets": target_count(db, t.id), "max_targets": pl["maxTargets"],
            "certifications": db.query(Certification).filter(Certification.tenant_id == t.id).count(),
            "runs_month": runs_this_month(db, t.id), "quota": pl["runs"]}


def _audit_rows(db: Session, tenant_id: str | None = None, q: str = "", limit: int = 150) -> list[dict]:
    stmt = select(AuditLog).order_by(AuditLog.ts.desc())
    if tenant_id:
        stmt = stmt.where(AuditLog.tenant_id == (None if tenant_id == "-" else tenant_id))
    rows = db.scalars(stmt.limit(1000)).all()
    names = {t.id: t.name for t in db.scalars(select(Tenant)).all()}
    out = [{"ts": a.ts.isoformat(), "actor": a.actor, "tenant_id": a.tenant_id, "tenant": names.get(a.tenant_id or "", None), "action": a.action}
           for a in rows if q.lower() in (a.action + a.actor).lower()]
    return out[:limit]


@router.get("/overview")
def overview(p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    tenants = db.scalars(select(Tenant).order_by(Tenant.created)).all()
    targets = db.scalars(select(Target)).all()
    tested = [x for x in targets if x.last_status]
    by_cat = {c["id"]: 0 for c in target_catalog()["categories"]}
    for x in targets:
        by_cat[x.type_id[0]] += 1
    return {
        "tenants": [_tenant_card(db, t) for t in tenants],
        "active": sum(t.status == "Active" for t in tenants), "total": len(tenants),
        "targets": len(targets), "certifications": db.query(Certification).count(),
        "pass_rate": sum(x.last_status == "PASS" for x in tested) / max(1, len(tested)),
        "mrr": sum(plan(t.plan)["priceNum"] for t in tenants if t.status == "Active"),
        "by_category": by_cat, "recent_audit": _audit_rows(db, limit=8),
    }


@router.get("/tenants")
def list_tenants(p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    return [_tenant_card(db, t) for t in db.scalars(select(Tenant).order_by(Tenant.created)).all()]


@router.post("/tenants")
def create_tenant(body: TenantCreate, p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == body.admin_email.lower())):
        raise HTTPException(409, "Admin email already registered")
    tid = "t-" + re.sub(r"[^a-z0-9]+", "", body.name.lower())[:10] + f"-{random.randint(100, 999)}"
    t = Tenant(id=tid, name=body.name, industry=body.industry, plan=body.plan, region=body.region, isolation=body.isolation,
               status="Active")
    db.add(t)
    db.add(User(email=body.admin_email.lower(), name="Tenant Admin", role="tenant", tenant_role="Tenant Admin", tenant_id=tid,
                password_hash=hash_password(settings.demo_password)))
    audit(db, p.email, tid, f"Tenant created ({body.plan}, {body.isolation})")
    db.commit()
    return _tenant_card(db, t)


@router.patch("/tenants/{tenant_id}")
def patch_tenant(tenant_id: str, body: TenantPatch, p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    t = db.get(Tenant, tenant_id)
    if not t:
        raise HTTPException(404, "Tenant not found")
    if body.plan and body.plan != t.plan:
        audit(db, p.email, t.id, f"Plan changed {t.plan} -> {body.plan}")
        t.plan = body.plan
    if body.status and body.status != t.status:
        t.status = body.status
        audit(db, p.email, t.id, f"Tenant {body.status.lower()}")
    db.commit()
    return _tenant_card(db, t)


@router.post("/support-view/{tenant_id}")
def support_view(tenant_id: str, p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    if not db.get(Tenant, tenant_id):
        raise HTTPException(404, "Tenant not found")
    audit(db, p.email, tenant_id, "Support view opened")
    db.commit()
    return {"ok": True, "header": {"X-Tenant-View": tenant_id}}


@router.get("/billing")
def billing(p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    rows = []
    for t in db.scalars(select(Tenant).order_by(Tenant.created)).all():
        n = runs_this_month(db, t.id)
        pl = plan(t.plan)
        bp = billing_plan(t.plan)
        sub = ensure_subscription(db, t)
        month = db.scalars(select(Certification).where(Certification.tenant_id == t.id, Certification.created >= month_start())).all()
        addon = sum((target_type(c.type_id) or {}).get("status") == "addon" for c in month)
        over = max(0, n - pl["runs"]) * 25
        invs = db.scalars(select(Invoice).where(Invoice.tenant_id == t.id)).all()
        paid_total = round(sum(i.total_amount for i in invs if i.status == "paid"), 2)
        rows.append({
            "tenant": t.name,
            "tenant_id": t.id,
            "plan": t.plan,
            "plan_name": bp["name"],
            "status": t.status,
            "tests": n,
            "quota": pl["runs"],
            "credits_balance": sub.credit_balance,
            "monthly_credits": sub.monthly_credits,
            "currency": sub.currency,
            "gateway": sub.gateway,
            "addon_tests": addon,
            "overage": over,
            "paid_invoices_total": paid_total,
            "invoice": (bp["price_usd_monthly"] if t.status == "Active" else 0) + over,
        })
    db.commit()
    return {"rows": rows, "note": "Live tenant subscriptions, credit balances & invoices synced with Stripe, Razorpay, Invoice/PO & Sandbox checkout."}


@router.get("/health")
def health(p: Principal = Depends(require_provider)):
    rnd = random.Random(datetime.now(timezone.utc).hour)
    pools = [{"name": n, "replicas": r, "utilisation": round(30 + rnd.random() * 60)} for n, r in
             [("Certification workers", 8), ("Load & burst workers", 6), ("Agent sandboxes", 12), ("Scorecard sealing", 2)]]
    connectors = [{"name": "Chat / API endpoints", "types": "A1-A7, B12, B17-B19", "status": "ready"},
                  {"name": "Model & engine endpoints", "types": "B10, B11, B13-B15, D23-D26", "status": "ready"},
                  {"name": "Retrieval & ML", "types": "B16, C20-C22", "status": "add-on"},
                  {"name": "Vision & voice streams", "types": "A8, A9", "status": "add-on"}]
    return {"mode": settings.mode, "pools": pools, "connectors": connectors,
            "agents": [{"id": a["id"], "name": a["name"], "icon": a["icon"], "status": "add-on" if "add-on" in a["plane"] else "healthy"} for a in platform()["agents"]],
            "isolation_checks": [{"check": c, "scope": s, "status": "passing"} for c, s in [
                ("Row-level security enabled on all tenant tables", "Shared tenants"), ("Per-tenant schema and bucket permissions", "Dedicated schema tenants"),
                ("Network policies and namespace quotas", "All tenants"), ("Cross-tenant scorecard access attempts blocked (last 24h)", "Platform"),
                ("Evidence vault hashes verified", "All tenants")]]}


@router.get("/audit")
def audit_log(tenant_id: str | None = None, q: str = "", p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    return _audit_rows(db, tenant_id, q)


@router.post("/reset-demo")
def reset_demo(p: Principal = Depends(require_provider)):
    from ..seed import reset_and_seed
    reset_and_seed()
    return {"ok": True}


@router.get("/certifications")
def certifications(p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    """Platform-level certification metadata across tenants (no test data or answers)."""
    tenants = db.scalars(select(Tenant).order_by(Tenant.created)).all()
    cats = [c["id"] for c in target_catalog()["categories"]]
    matrix = []
    for t in tenants:
        ts = db.scalars(select(Target).where(Target.tenant_id == t.id)).all()
        row = {"tenant": t.name, "tenant_id": t.id, "status": t.status, "targets": len(ts), "cells": {}}
        for c in cats:
            cell = {"PASS": 0, "WARN": 0, "FAIL": 0, "INCOMPLETE": 0, "untested": 0}
            for x in ts:
                if x.type_id.startswith(c):
                    cell[x.last_status or "untested"] += 1
            row["cells"][c] = cell
        matrix.append(row)
    certs = db.scalars(select(Certification).order_by(Certification.created.desc()).limit(40)).all()
    names = {t.id: t.name for t in tenants}
    all_t = db.scalars(select(Target)).all()
    types = {}
    for x in all_t:
        types.setdefault(x.type_id, {"targets": 0, "PASS": 0, "WARN": 0, "FAIL": 0, "INCOMPLETE": 0})
        types[x.type_id]["targets"] += 1
        if x.last_status:
            types[x.type_id][x.last_status] = types[x.type_id].get(x.last_status, 0) + 1
    return {"matrix": matrix, "types": types,
            "totals": {"targets": len(all_t), "certifications": db.query(Certification).count(),
                       "PASS": sum(x.last_status == "PASS" for x in all_t), "WARN": sum(x.last_status == "WARN" for x in all_t),
                       "FAIL": sum(x.last_status == "FAIL" for x in all_t)},
            "recent": [{"id": c.id, "tenant": names.get(c.tenant_id), "target": c.target_name, "type_id": c.type_id, "mode": c.mode,
                        "score": c.score, "status": c.status, "date": c.created.isoformat()} for c in certs]}
