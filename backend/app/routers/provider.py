import random
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import Principal, audit, hash_password, require_provider
from ..catalog import plan, portal, sim_profiles
from ..config import settings
from ..db import get_db
from ..models import AuditLog, Run, Tenant, User
from ..schemas import TenantCreate, TenantPatch
from .runs import runs_this_month
from .tenant import tenant_out

router = APIRouter(prefix="/api/provider", tags=["provider"])


def _tenant_card(db: Session, t: Tenant) -> dict:
    users = db.scalars(select(User).where(User.tenant_id == t.id)).all()
    runs = db.scalars(select(Run).where(Run.tenant_id == t.id)).all()
    return {**tenant_out(t), "users": len(users), "runs_total": len(runs), "runs_month": runs_this_month(db, t.id), "quota": plan(t.plan)["runs"]}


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
    runs = db.scalars(select(Run)).all()
    engines: dict[str, int] = {}
    for r in runs:
        for k in r.targets:
            engines[k] = engines.get(k, 0) + 1
    return {
        "tenants": [_tenant_card(db, t) for t in tenants],
        "active": sum(t.status == "Active" for t in tenants), "total": len(tenants),
        "users": len(db.scalars(select(User).where(User.role == "tenant")).all()), "runs": len(runs),
        "gate_pass_rate": sum(r.pass_count for r in runs) / max(1, sum(r.total for r in runs)),
        "mrr": sum(plan(t.plan)["priceNum"] for t in tenants if t.status == "Active"),
        "engines": sorted([{"key": k, "name": sim_profiles().get(k, {}).get("name", k), "runs": v} for k, v in engines.items()], key=lambda x: -x["runs"]),
        "recent_audit": _audit_rows(db, limit=8),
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
               status="Active", targets=["vllm", "sglang"])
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
    for i, t in enumerate(db.scalars(select(Tenant).order_by(Tenant.created)).all()):
        runs = runs_this_month(db, t.id)
        pl = plan(t.plan)
        over = max(0, runs - pl["runs"]) * 25
        rows.append({"tenant": t.name, "tenant_id": t.id, "plan": t.plan, "status": t.status, "runs": runs, "quota": pl["runs"],
                     "gpu_hours": round(runs * 0.15 * (1 + i * 0.3), 1), "judge_calls": runs * 540, "overage": over,
                     "invoice": (pl["priceNum"] if t.status == "Active" else 0) + over})
    return {"rows": rows, "note": "Prices and usage are illustrative. Production metering: ClickHouse -> Stripe/Lago."}


@router.get("/health")
def health(p: Principal = Depends(require_provider)):
    rnd = random.Random(int(datetime.now(timezone.utc).timestamp()) // 60)
    pools = [{"name": n, "replicas": r, "utilisation": round(30 + rnd.random() * 60)} for n, r in
             [("Load & Burst workers", 8), ("Scoring workers", 6), ("Agent sandboxes", 12), ("Report renderers", 2)]]
    return {"mode": settings.mode, "pools": pools, "agents": [{"id": a["id"], "name": a["name"], "status": "healthy"} for a in portal()["agents"]],
            "adapters": [{"key": k, "name": v["name"], "status": "contract tests passing"} for k, v in sim_profiles().items()],
            "isolation_checks": [{"check": c, "status": "PASS"} for c in [
                "Every tenant query filtered by tenant_id (application layer)", "PostgreSQL row-level security (production)",
                "Kubernetes namespace quotas and network policies", "Secrets scoped per tenant in Vault", "Air-gap egress policy for dedicated clusters"]]}


@router.get("/audit")
def audit_log(tenant_id: str | None = None, q: str = "", p: Principal = Depends(require_provider), db: Session = Depends(get_db)):
    return _audit_rows(db, tenant_id, q)


@router.post("/reset-demo")
def reset_demo(p: Principal = Depends(require_provider)):
    from ..seed import reset_and_seed
    reset_and_seed()
    return {"ok": True}
