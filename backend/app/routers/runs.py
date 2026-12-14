"""Evaluation runs (tenant-scoped). The journey UI calls:
   POST /api/runs/stage   -> run one or more phases without persisting (validate, traffic, score)
   POST /api/runs         -> full pipeline, persisted with evidence pack (quota enforced)
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..agents.orchestrator import PHASES, new_run_id, run_pipeline
from ..auth import audit, tenant_context
from ..catalog import plan
from ..db import get_db
from ..engine.simulator import summary
from ..models import Run, Tenant
from ..schemas import RunSpec

router = APIRouter(prefix="/api/runs", tags=["runs"])


def tenant_dict(t: Tenant) -> dict:
    return {"id": t.id, "name": t.name, "isolation": t.isolation, "region": t.region, "plan": t.plan}


def runs_this_month(db: Session, tenant_id: str) -> int:
    now = datetime.now(timezone.utc)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return db.scalar(select(func.count()).select_from(Run).where(Run.tenant_id == tenant_id, Run.created >= start)) or 0


def run_row(r: Run) -> dict:
    return {"id": r.id, "date": r.created.isoformat(), "use_case": r.use_case, "targets": r.targets, "created_by": r.created_by,
            "recommendation": r.recommendation, "pass_count": r.pass_count, "total": r.total, "best": r.best,
            "caor_per_1k": r.caor_per_1k, "quality": r.quality}


class StageRequest(BaseModel):
    spec: RunSpec
    phases: list[str]
    run_id: str | None = None


@router.post("/stage")
async def stage(body: StageRequest, ctx=Depends(tenant_context)):
    p, tenant = ctx
    bad = [x for x in body.phases if x not in PHASES]
    if bad:
        raise HTTPException(422, f"Unknown phases {bad}")
    try:
        c = await run_pipeline(body.spec, tenant_dict(tenant), p.email, body.phases, body.run_id)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {"run_id": c.run_id, "events": c.events, "results": c.results, "decisions": c.decisions, "recommendation": c.recommendation,
            "roi": c.roi, "trust": c.trust, "drift": c.drift}


@router.post("")
async def create_run(spec: RunSpec, run_id: str | None = None, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, tenant = ctx
    quota = plan(tenant.plan)["runs"]
    if runs_this_month(db, tenant.id) >= quota:
        raise HTTPException(429, f"Monthly run quota reached for the {tenant.plan} plan ({quota})")
    try:
        c = await run_pipeline(spec, tenant_dict(tenant), p.email, None, run_id or new_run_id())
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    sums = [summary(r) for r in c.results]
    run = Run(id=c.run_id, tenant_id=tenant.id, use_case=spec.use_case, targets=[t.key for t in spec.targets], created_by=p.email,
              recommendation=c.recommendation, pass_count=sum(d["decision"] == "PASS" for d in c.decisions), total=len(c.decisions),
              best=c.best["name"] if c.best else None, caor_per_1k=round(c.best["caor_burst"] * 1000, 3) if c.best else None,
              quality=round(sum(s["quality_pass_rate"] for s in sums) / max(1, len(sums)), 4), spec=spec.model_dump(), pack=c.pack, events=c.events)
    db.add(run)
    audit(db, p.email, tenant.id, f"Run {c.run_id} completed ({spec.use_case}); evidence pack stored" + (" [support view]" if p.support_view else ""))
    db.commit()
    return {"run": run_row(run), "events": c.events, "results": c.results, "decisions": c.decisions, "pack": c.pack}


@router.get("")
def list_runs(use_case: str | None = None, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    q = select(Run).where(Run.tenant_id == tenant.id)
    if use_case:
        q = q.where(Run.use_case == use_case)
    return [run_row(r) for r in db.scalars(q.order_by(Run.created.desc())).all()]


@router.get("/{run_id}")
def get_run(run_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    r = db.get(Run, run_id)
    if not r or r.tenant_id != tenant.id:  # tenant isolation: never reveal other tenants' runs
        raise HTTPException(404, "Run not found")
    return {**run_row(r), "pack": r.pack, "events": r.events, "spec": r.spec}


@router.get("/{run_id}/evidence")
def evidence(run_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, tenant = ctx
    r = db.get(Run, run_id)
    if not r or r.tenant_id != tenant.id:
        raise HTTPException(404, "Run not found")
    return r.pack
