import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import audit, hash_password, tenant_context
from ..catalog import plan
from ..config import settings
from ..db import get_db
from ..models import ApiKey, User
from ..schemas import InviteUser
from .common import runs_this_month, target_count, tenant_out

router = APIRouter(prefix="/api/tenant", tags=["tenant"])


@router.get("/dashboard")
def dashboard(ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Workspace header data; assurance KPIs come from /api/assurance/summary."""
    _, t = ctx
    users = db.scalars(select(User).where(User.tenant_id == t.id)).all()
    return {"tenant": tenant_out(t), "plan": plan(t.plan), "runs_this_month": runs_this_month(db, t.id), "targets": target_count(db, t.id),
            "users": [{"name": u.name, "email": u.email, "role": u.tenant_role} for u in users]}


@router.get("/settings")
def get_settings(ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    _, t = ctx
    users = db.scalars(select(User).where(User.tenant_id == t.id)).all()
    keys = db.scalars(select(ApiKey).where(ApiKey.tenant_id == t.id)).all()
    return {"tenant": tenant_out(t), "plan": plan(t.plan),
            "users": [{"name": u.name, "email": u.email, "role": u.tenant_role} for u in users],
            "keys": [{"masked": k.masked, "created": k.created.date().isoformat()} for k in keys]}


@router.post("/users")
def invite(body: InviteUser, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, t = ctx
    count = len(db.scalars(select(User).where(User.tenant_id == t.id)).all())
    if count >= plan(t.plan)["users"]:
        raise HTTPException(422, "Seat limit reached for this plan")
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, "Email already registered")
    db.add(User(email=body.email.lower(), name=body.name, role="tenant", tenant_role=body.tenant_role, tenant_id=t.id,
                password_hash=hash_password(settings.demo_password)))
    audit(db, p.email, t.id, f"User invited: {body.email}")
    db.commit()
    return {"ok": True, "note": f"Demo: initial password is '{settings.demo_password}'"}


@router.post("/keys")
def new_key(ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    p, t = ctx
    raw = "pvk_" + secrets.token_urlsafe(24)
    masked = raw[:8] + "****" + raw[-4:]
    db.add(ApiKey(tenant_id=t.id, masked=masked, key_hash=hashlib.sha256(raw.encode()).hexdigest()))
    audit(db, p.email, t.id, "API key generated")
    db.commit()
    return {"key": raw, "masked": masked, "note": "Shown once. Store it in your secrets manager (production: HashiCorp Vault)."}
