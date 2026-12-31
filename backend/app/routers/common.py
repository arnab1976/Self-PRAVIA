"""Helpers shared by the tenant, target and provider routers."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Certification, Target, Tenant


def tenant_dict(t: Tenant) -> dict:
    return {"id": t.id, "name": t.name, "isolation": t.isolation, "region": t.region, "plan": t.plan}


def tenant_out(t: Tenant) -> dict:
    return {"id": t.id, "name": t.name, "industry": t.industry, "plan": t.plan, "region": t.region, "isolation": t.isolation,
            "status": t.status, "created": t.created.date().isoformat()}


def month_start() -> datetime:
    return datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def runs_this_month(db: Session, tenant_id: str) -> int:
    """Tests (certify, compare, regression, monitor) used this month - metered against the plan quota."""
    return db.scalar(select(func.count()).select_from(Certification).where(Certification.tenant_id == tenant_id,
                                                                           Certification.created >= month_start())) or 0


def target_count(db: Session, tenant_id: str) -> int:
    return db.scalar(select(func.count()).select_from(Target).where(Target.tenant_id == tenant_id)) or 0
