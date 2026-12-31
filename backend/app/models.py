"""ORM models. Every tenant-owned table carries tenant_id; all tenant queries filter on it
(see app/auth.py::tenant_context). In PostgreSQL deployments, add row-level security
policies on tenant_id as a second line of defence (docs/MULTI_TENANCY.md)."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Tenant(Base):
    __tablename__ = "tenants"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    industry: Mapped[str] = mapped_column(String(100), default="")
    plan: Mapped[str] = mapped_column(String(32), default="Lab")
    region: Mapped[str] = mapped_column(String(100), default="")
    isolation: Mapped[str] = mapped_column(String(100), default="Shared (row-level security)")
    status: Mapped[str] = mapped_column(String(32), default="Active")
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    users: Mapped[list["User"]] = relationship(back_populates="tenant", cascade="all, delete-orphan")


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(16))  # "provider" | "tenant"
    tenant_role: Mapped[str] = mapped_column(String(64), default="")  # Tenant Admin, AI Platform Engineer, ...
    tenant_id: Mapped[str | None] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(256))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    tenant: Mapped[Tenant | None] = relationship(back_populates="users")


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    actor: Mapped[str] = mapped_column(String(200))
    tenant_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    action: Mapped[str] = mapped_column(Text)


class ApiKey(Base):
    __tablename__ = "api_keys"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    masked: Mapped[str] = mapped_column(String(64))
    key_hash: Mapped[str] = mapped_column(String(128))
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Target(Base):
    """A tenant's registered system under test (one of the 27 target types)."""
    __tablename__ = "targets"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    type_id: Mapped[str] = mapped_column(String(8), index=True)
    version: Mapped[str] = mapped_column(String(40), default="1.0")
    endpoint: Mapped[str] = mapped_column(String(400), default="")
    owner: Mapped[str] = mapped_column(String(200), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    environment: Mapped[str] = mapped_column(String(40), default="Staging")
    overrides: Mapped[dict] = mapped_column(JSON, default=dict)      # param_id -> scenario threshold
    scenario: Mapped[str] = mapped_column(String(20), default="staging")  # pilot | staging | production
    jurisdiction: Mapped[str] = mapped_column(String(16), default="GLOBAL")  # GLOBAL | IN | EU | US | UK | SG | AE | BR | LATAM
    sector: Mapped[str] = mapped_column(String(32), default="general")       # general | healthcare | finance | insurance | public_sector
    card_weights: Mapped[dict] = mapped_column(JSON, default=dict)           # card_id -> tenant-tuned weight pct (>= 55% regulatory floor)
    test_items: Mapped[int] = mapped_column(Integer, default=0)
    monitor: Mapped[str] = mapped_column(String(20), default="off")   # off | weekly | monthly
    sim_quality: Mapped[float] = mapped_column(Float, default=0.7)    # simulated mode only
    conn: Mapped[str] = mapped_column(String(40), default="")         # chat_api | engine | agent_api | ...
    adapter: Mapped[str] = mapped_column(String(40), default="openai_compat")
    model_name: Mapped[str] = mapped_column(String(200), default="default")
    api_key_enc: Mapped[str] = mapped_column(Text, default="")
    admin_key_enc: Mapped[str] = mapped_column(Text, default="")
    test_pack: Mapped[list] = mapped_column(JSON, default=list)
    param_packs: Mapped[list] = mapped_column(JSON, default=list)
    conn_status: Mapped[str] = mapped_column(String(20), default="unknown")  # unknown | reachable | unreachable | simulated
    conn_error: Mapped[str] = mapped_column(Text, default="")
    conn_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_cert_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    last_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_simulated: Mapped[bool] = mapped_column(Boolean, default=False)


class Certification(Base):
    """One scorecard: a target tested in a mode (certify | compare | regression | monitor)."""
    __tablename__ = "certifications"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    target_id: Mapped[str] = mapped_column(ForeignKey("targets.id"), index=True)
    target_name: Mapped[str] = mapped_column(String(200))
    type_id: Mapped[str] = mapped_column(String(8), index=True)
    category: Mapped[str] = mapped_column(String(2), index=True)
    mode: Mapped[str] = mapped_column(String(16), default="certify")
    version: Mapped[str] = mapped_column(String(40), default="1.0")
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    created_by: Mapped[str] = mapped_column(String(200))
    score: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(16), default="FAIL")
    groups: Mapped[dict] = mapped_column(JSON, default=dict)
    params: Mapped[list] = mapped_column(JSON, default=list)
    reasons: Mapped[list] = mapped_column(JSON, default=list)
    events: Mapped[list] = mapped_column(JSON, default=list)
    pack: Mapped[dict] = mapped_column(JSON, default=dict)
    baseline_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    compare_group: Mapped[str | None] = mapped_column(String(64), nullable=True)


class CertJob(Base):
    """Background certification run (used for live tests that call a real endpoint)."""
    __tablename__ = "cert_jobs"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    target_id: Mapped[str] = mapped_column(ForeignKey("targets.id"), index=True)
    actor: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(16), default="certify")
    status: Mapped[str] = mapped_column(String(16), default="queued")  # queued | running | done | error
    cert_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    error: Mapped[str] = mapped_column(Text, default="")
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Subscription(Base):
    """Per-tenant subscription, billing cycle, gateway state, and unlocked add-ons."""
    __tablename__ = "subscriptions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), unique=True, index=True)
    plan_id: Mapped[str] = mapped_column(String(32), default="Free")
    billing_cycle: Mapped[str] = mapped_column(String(16), default="monthly")  # monthly | annual
    status: Mapped[str] = mapped_column(String(24), default="active")         # active | trialing | past_due | canceled
    currency: Mapped[str] = mapped_column(String(8), default="USD")           # USD | INR
    gateway: Mapped[str] = mapped_column(String(24), default="sandbox")       # sandbox | stripe | razorpay | invoice
    external_sub_id: Mapped[str] = mapped_column(String(120), default="")
    payment_method_label: Mapped[str] = mapped_column(String(120), default="")
    billing_email: Mapped[str] = mapped_column(String(200), default="")
    billing_company: Mapped[str] = mapped_column(String(200), default="")
    billing_country: Mapped[str] = mapped_column(String(64), default="US")
    tax_id: Mapped[str] = mapped_column(String(64), default="")               # GSTIN / VAT / EIN
    credit_balance: Mapped[int] = mapped_column(Integer, default=15)
    monthly_credits: Mapped[int] = mapped_column(Integer, default=15)
    extra_jurisdictions: Mapped[int] = mapped_column(Integer, default=0)
    addon_modules: Mapped[list] = mapped_column(JSON, default=list)           # ["vision", "voice", "retrieval", "ml"]
    current_period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    current_period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CreditLedger(Base):
    """Itemized credit grants, top-ups, and per-iteration credit deductions."""
    __tablename__ = "credit_ledger"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    delta: Mapped[int] = mapped_column(Integer)                               # positive = credit grant/top-up, negative = usage
    balance_after: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(240))
    category: Mapped[str] = mapped_column(String(24), default="usage")        # grant | topup | usage | refund | plan_change
    cert_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    target_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    target_name: Mapped[str] = mapped_column(String(200), default="")
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Invoice(Base):
    """Paid or open invoices generated by tenant plan upgrades, top-ups, or add-on purchases."""
    __tablename__ = "invoices"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    tax_amount: Mapped[float] = mapped_column(Float, default=0.0)
    total_amount: Mapped[float] = mapped_column(Float, default=0.0)
    currency: Mapped[str] = mapped_column(String(8), default="USD")
    status: Mapped[str] = mapped_column(String(24), default="paid")           # paid | open | void
    gateway: Mapped[str] = mapped_column(String(24), default="sandbox")
    external_invoice_id: Mapped[str] = mapped_column(String(120), default="")
    payment_method: Mapped[str] = mapped_column(String(120), default="")
    tax_id: Mapped[str] = mapped_column(String(64), default="")
    description: Mapped[str] = mapped_column(String(240), default="")
    line_items: Mapped[list] = mapped_column(JSON, default=list)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
