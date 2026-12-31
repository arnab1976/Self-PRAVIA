"""Authentication (JWT), password hashing and tenant-context resolution.

Roles:
  provider - operates the platform; may open a tenant workspace in audited "support view"
             by sending the header  X-Tenant-View: <tenant_id>
  tenant   - bound to exactly one tenant; can never see another tenant's data
"""
from __future__ import annotations

import hashlib
import hmac
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import AuditLog, Tenant, User

_bearer = HTTPBearer(auto_error=False)


# ---------------- passwords ----------------
def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 120_000)
    return f"pbkdf2${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_hex, dk_hex = stored.split("$")
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 120_000)
    return hmac.compare_digest(dk.hex(), dk_hex)


# ---------------- tokens ----------------
def create_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "tid": user.tenant_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=settings.jwt_hours),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


@dataclass
class Principal:
    user: User
    role: str
    tenant_id: str | None  # effective tenant (own tenant, or support-view tenant for provider)
    support_view: bool = False

    @property
    def email(self) -> str:
        return self.user.email


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token") from exc
    user = db.get(User, int(payload["sub"]))
    if not user or not user.active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found or inactive")
    return user


def principal(
    user: User = Depends(current_user),
    x_tenant_view: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> Principal:
    if user.role == "provider":
        if x_tenant_view:
            if not db.get(Tenant, x_tenant_view):
                raise HTTPException(404, "Tenant not found")
            return Principal(user, "provider", x_tenant_view, support_view=True)
        return Principal(user, "provider", None)
    return Principal(user, "tenant", user.tenant_id)


def require_provider(p: Principal = Depends(principal)) -> Principal:
    if p.role != "provider" or p.support_view:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Provider console only")
    return p


def tenant_context(p: Principal = Depends(principal), db: Session = Depends(get_db)) -> tuple[Principal, Tenant]:
    """Resolve the tenant every tenant-scoped endpoint operates on."""
    if not p.tenant_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tenant workspace required (providers: send X-Tenant-View)")
    tenant = db.get(Tenant, p.tenant_id)
    if not tenant:
        raise HTTPException(404, "Tenant not found")
    if tenant.status != "Active" and p.role == "tenant":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tenant suspended")
    return p, tenant


def audit(db: Session, actor: str, tenant_id: str | None, action: str) -> None:
    db.add(AuditLog(actor=actor, tenant_id=tenant_id, action=action))
