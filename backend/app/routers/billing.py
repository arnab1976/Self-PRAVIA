"""Tenant Billing, Plan Subscriptions, Credit Top-Ups, Add-Ons & Payment Gateway API."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import audit, tenant_context
from ..db import get_db
from ..engine.billing import (
    billing_overview,
    ensure_subscription,
    invoice_out,
    process_addon_purchase,
    process_credit_topup,
    process_plan_checkout,
)
from ..models import Invoice

router = APIRouter(prefix="/api/billing", tags=["billing"])


class CheckoutIn(BaseModel):
    plan_id: str = Field(min_length=2)
    billing_cycle: str = Field("monthly", pattern="^(monthly|annual)$")
    currency: str = Field("USD", pattern="^(USD|INR)$")
    gateway: str = Field("sandbox", pattern="^(stripe|razorpay|invoice|sandbox)$")
    payment_method: str = ""
    billing_email: str = ""
    billing_company: str = ""
    billing_country: str = "US"
    tax_id: str = ""
    promo_code: str = ""


class TopUpIn(BaseModel):
    pack_id: str = Field(min_length=2)
    currency: str = Field("USD", pattern="^(USD|INR)$")
    gateway: str = Field("sandbox", pattern="^(stripe|razorpay|invoice|sandbox)$")
    payment_method: str = ""
    tax_id: str = ""
    promo_code: str = ""


class AddonIn(BaseModel):
    addon_id: str = Field(min_length=2)
    currency: str = Field("USD", pattern="^(USD|INR)$")
    gateway: str = Field("sandbox", pattern="^(stripe|razorpay|invoice|sandbox)$")
    payment_method: str = ""
    tax_id: str = ""
    promo_code: str = ""


class BillingProfileIn(BaseModel):
    billing_company: str | None = None
    billing_email: str | None = None
    billing_country: str | None = None
    currency: str | None = None
    gateway: str | None = None
    tax_id: str | None = None


@router.get("/overview")
def get_billing_overview(ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Return active tenant subscription, live usage meters, available plans, credit packs, add-ons, ledger, and invoices."""
    _, tenant = ctx
    overview = billing_overview(db, tenant)
    db.commit()
    return overview


@router.post("/checkout")
def checkout_plan(body: CheckoutIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Upgrade or switch a tenant subscription via Stripe, Razorpay, Enterprise Invoice/PO, or Sandbox checkout."""
    p, tenant = ctx
    try:
        res = process_plan_checkout(
            db,
            tenant,
            p.email,
            plan_id=body.plan_id,
            billing_cycle=body.billing_cycle,
            currency=body.currency,
            gateway=body.gateway,
            payment_method=body.payment_method,
            billing_email=body.billing_email or p.email,
            billing_company=body.billing_company or tenant.name,
            billing_country=body.billing_country,
            tax_id=body.tax_id,
            promo_code=body.promo_code,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    db.commit()
    return {**res, "overview": billing_overview(db, tenant)}


@router.post("/topup")
def buy_credits(body: TopUpIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Purchase a prepaid evaluation credit pack."""
    p, tenant = ctx
    try:
        res = process_credit_topup(
            db,
            tenant,
            p.email,
            pack_id=body.pack_id,
            currency=body.currency,
            gateway=body.gateway,
            payment_method=body.payment_method,
            tax_id=body.tax_id,
            promo_code=body.promo_code,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    db.commit()
    return {**res, "overview": billing_overview(db, tenant)}


@router.post("/addons")
def buy_addon(body: AddonIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Activate an extra country jurisdiction or specialized assurance add-on module."""
    p, tenant = ctx
    try:
        res = process_addon_purchase(
            db,
            tenant,
            p.email,
            addon_id=body.addon_id,
            currency=body.currency,
            gateway=body.gateway,
            payment_method=body.payment_method,
            tax_id=body.tax_id,
            promo_code=body.promo_code,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    db.commit()
    return {**res, "overview": billing_overview(db, tenant)}


@router.post("/invoices/{invoice_id}/pay")
def settle_invoice(invoice_id: str, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Mark an open Enterprise/PO invoice as paid."""
    p, tenant = ctx
    inv = db.get(Invoice, invoice_id)
    if not inv or inv.tenant_id != tenant.id:
        raise HTTPException(404, "Invoice not found")
    if inv.status == "paid":
        return {"invoice": invoice_out(inv), "overview": billing_overview(db, tenant)}
    inv.status = "paid"
    audit(db, p.email, tenant.id, f"Invoice settled: {inv.id} ({inv.currency} {inv.total_amount})")
    db.commit()
    return {"invoice": invoice_out(inv), "overview": billing_overview(db, tenant)}


@router.patch("/profile")
def update_billing_profile(body: BillingProfileIn, ctx=Depends(tenant_context), db: Session = Depends(get_db)):
    """Save tenant billing contact, currency preference, gateway preference, and Tax ID / GSTIN."""
    p, tenant = ctx
    sub = ensure_subscription(db, tenant)
    if body.billing_company is not None:
        sub.billing_company = body.billing_company.strip()
    if body.billing_email is not None:
        sub.billing_email = body.billing_email.strip()
    if body.billing_country is not None:
        sub.billing_country = body.billing_country.strip()
    if body.currency in ("USD", "INR"):
        sub.currency = body.currency
    if body.gateway in ("stripe", "razorpay", "invoice", "sandbox"):
        sub.gateway = body.gateway
    if body.tax_id is not None:
        sub.tax_id = body.tax_id.strip()
    audit(db, p.email, tenant.id, "Billing profile & tax details updated")
    db.commit()
    return billing_overview(db, tenant)
