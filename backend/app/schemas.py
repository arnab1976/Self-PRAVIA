"""Pydantic contracts for auth and tenancy. Target and certification contracts live in routers/targets.py
(they mirror the portal's 'Inputs & Outputs' page)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

EMAIL = r"^[^@\s]+@[^@\s]+$"

# ---------------- auth ----------------
class LoginRequest(BaseModel):
    role: Literal["provider", "tenant"]
    email: str
    password: str
    tenant_id: str | None = None


class LoginResponse(BaseModel):
    token: str
    role: str
    name: str
    email: str
    tenant_id: str | None
    tenant_name: str | None = None
    tenant_role: str = ""


# ---------------- tenancy ----------------
class TenantCreate(BaseModel):
    name: str = Field(min_length=2)
    industry: str = "Banking (BFSI)"
    plan: Literal["Free", "Lab", "Pro", "Enterprise"] = "Lab"
    region: str = "India - Mumbai"
    isolation: str = "Shared (row-level security)"
    admin_email: str = Field(pattern=EMAIL)


class TenantPatch(BaseModel):
    plan: Literal["Free", "Lab", "Pro", "Enterprise"] | None = None
    status: Literal["Active", "Suspended"] | None = None


class InviteUser(BaseModel):
    name: str
    email: str = Field(pattern=EMAIL)
    tenant_role: str = "Business Viewer"
