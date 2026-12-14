"""Demo data: provider account, 4 tenants with users, and historical simulated runs.
Run directly:  python -m app.seed"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from .agents.orchestrator import run_pipeline
from .auth import hash_password
from .catalog import portal
from .config import settings
from .db import Base, SessionLocal, engine
from .engine.simulator import summary
from .models import AuditLog, Run, Tenant, User
from .schemas import BurstLoad, LoadSpec, RunSpec, TargetRef

UCS = ["UC-01", "UC-02", "UC-03", "UC-04", "UC-05", "UC-08"]


def _seed_runs(db, t: Tenant, n: int, ti: int, users: list[User]) -> None:
    for i in range(n):
        uc = UCS[(i + ti) % len(UCS)]
        keys = t.targets[: 2 + ((i + ti) % 2)]
        spec = RunSpec(use_case=uc, targets=[TargetRef(key=k) for k in keys],
                       load=LoadSpec(burst=BurstLoad(burst_rps=100 + (i * 37 + ti * 11) % 80)), seed=500 + i * 31 + ti * 7)
        created = datetime.now(timezone.utc) - timedelta(days=i * 4 + ti + 1)
        rid = f"run_{created:%Y-%m-%d}_{1000 + i * 137 + ti * 53}"
        user = users[i % len(users)]
        ctx = asyncio.run(run_pipeline(spec, {"id": t.id, "name": t.name, "isolation": t.isolation, "region": t.region, "plan": "Enterprise"},
                                       user.email, None, rid))
        sums = [summary(r) for r in ctx.results]
        db.add(Run(id=rid, tenant_id=t.id, created=created, use_case=uc, targets=keys, created_by=user.email,
                   recommendation=ctx.recommendation, pass_count=sum(d["decision"] == "PASS" for d in ctx.decisions), total=len(ctx.decisions),
                   best=ctx.best["name"] if ctx.best else None, caor_per_1k=round(ctx.best["caor_burst"] * 1000, 3) if ctx.best else None,
                   quality=round(sum(s["quality_pass_rate"] for s in sums) / max(1, len(sums)), 4), spec=spec.model_dump(), pack=ctx.pack,
                   events=ctx.events))


def seed(db) -> None:
    if db.scalar(select(User).where(User.role == "provider")):
        return
    pw = hash_password(settings.demo_password)
    prov = portal()["provider"]
    db.add(User(email=prov["email"], name=prov["name"], role="provider", password_hash=pw))
    for ti, s in enumerate(portal()["tenantSeeds"]):
        t = Tenant(id=s["id"], name=s["name"], industry=s["industry"], plan=s["plan"], region=s["region"], isolation=s["isolation"],
                   status=s["status"], targets=s["targets"], created=datetime.fromisoformat(s["created"]).replace(tzinfo=timezone.utc))
        db.add(t)
        users = [User(email=u["email"], name=u["name"], role="tenant", tenant_role=u["role"], tenant_id=t.id, password_hash=pw) for u in s["users"]]
        db.add_all(users)
        db.flush()
        _seed_runs(db, t, [6, 4, 2, 3][ti] if ti < 4 else 2, ti, users)
    db.add(AuditLog(actor="system", tenant_id=None, action="Demo data seeded"))
    db.commit()


def init_db() -> None:
    Base.metadata.create_all(engine)
    if settings.seed_demo_data:
        with SessionLocal() as db:
            seed(db)


def reset_and_seed() -> None:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)


if __name__ == "__main__":
    reset_and_seed()
    print("Seeded demo data. Provider: admin@pravia.io / demo")
