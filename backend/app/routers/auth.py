from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import Principal, audit, create_token, principal, verify_password
from ..db import get_db
from ..models import Tenant, User
from ..schemas import LoginRequest, LoginResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not user or not verify_password(body.password, user.password_hash) or user.role != body.role:
        raise HTTPException(401, "Invalid credentials")
    if user.role == "tenant":
        if body.tenant_id and body.tenant_id != user.tenant_id:
            raise HTTPException(401, "User does not belong to this tenant")
        tenant = db.get(Tenant, user.tenant_id)
        if not tenant or tenant.status != "Active":
            audit(db, user.email, user.tenant_id, "Sign-in blocked: tenant suspended")
            db.commit()
            raise HTTPException(403, "This tenant is suspended. Contact your provider.")
    tenant_name = db.get(Tenant, user.tenant_id).name if user.tenant_id else None
    audit(db, user.email, user.tenant_id, f"{user.role.title()} signed in")
    db.commit()
    return LoginResponse(token=create_token(user), role=user.role, name=user.name, email=user.email,
                         tenant_id=user.tenant_id, tenant_name=tenant_name, tenant_role=user.tenant_role)


@router.get("/me")
def me(p: Principal = Depends(principal)):
    u = p.user
    return {"email": u.email, "name": u.name, "role": u.role, "tenant_id": u.tenant_id, "tenant_role": u.tenant_role,
            "effective_tenant": p.tenant_id, "support_view": p.support_view}


@router.get("/demo-accounts")
def demo_accounts(db: Session = Depends(get_db)):
    """Lists the first user of each tenant for the demo sign-in screen. Disable in production."""
    tenants = db.scalars(select(Tenant).order_by(Tenant.status, Tenant.created)).all()  # active tenants first
    out = []
    for t in tenants:
        u = db.scalar(select(User).where(User.tenant_id == t.id).order_by(User.id))
        users = db.scalars(select(User).where(User.tenant_id == t.id).order_by(User.id)).all()
        out.append({"id": t.id, "name": t.name, "status": t.status, "email": u.email if u else None,
                    "users": [{"email": x.email, "name": x.name, "role": x.tenant_role} for x in users]})
    prov = db.scalar(select(User).where(User.role == "provider"))
    return {"provider": prov.email if prov else None, "tenants": out}
