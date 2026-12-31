"""PRAVIA hybrid billing, category-weighted evaluation credit metering, entitlements, and payment gateway engine."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import os
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..catalog import target_type
from ..models import AuditLog, Certification, CreditLedger, Invoice, Subscription, Target, Tenant, User
from .regulations import normalize_jurisdiction

ANNUAL_DISCOUNT_PCT = 20
INDIA_GST_RATE = 0.18

PROMO_CODES: dict[str, dict] = {
    "PRAVIA20": {"pct": 20, "label": "20% launch partner discount"},
    "STARTUP15": {"pct": 15, "label": "15% startup accelerator discount"},
    "AUDIT10": {"pct": 10, "label": "10% compliance audit discount"},
}

BILLING_PLANS: list[dict] = [
    {
        "id": "Free",
        "name": "Free (Sandbox)",
        "tagline": "Try PRAVIA on core AI assistants with Global Baseline compliance.",
        "badge": "Free Forever",
        "price_usd_monthly": 0,
        "price_inr_monthly": 0,
        "max_targets": 2,
        "monthly_credits": 15,
        "overage_usd": None,
        "overage_inr": None,
        "max_seats": 2,
        "max_jurisdictions": 0,  # Global Baseline only
        "included_addons": 0,
        "max_compare_targets": 2,
        "allow_custom_weights": False,
        "allow_agent_types": False,
        "allowed_modes": ["certify", "compare"],
        "recommendation_depth": "summary",
        "retention_days": 14,
        "isolation": "Shared (row-level security)",
        "highlights": [
            "Up to 2 registered targets (Core A1, A2, A6, A7, B, C)",
            "15 evaluation credits / month (hard stop, upgrade anytime)",
            "Global Baseline compliance (ISO/IEC 42001 + NIST + OWASP)",
            "Certify + 2-target Compare (Snapshot Compare always free)",
            "Audit readiness summary (P0/P1/P2 counts + top 2 fixes)",
            "2 team seats · 14-day evidence retention",
        ],
    },
    {
        "id": "Lab",
        "name": "Starter (Lab)",
        "tagline": "For AI teams certifying chatbots, RAG apps, and multi-agent workflows.",
        "badge": "Team Starter",
        "price_usd_monthly": 299,
        "price_inr_monthly": 24999,
        "max_targets": 5,
        "monthly_credits": 100,
        "overage_usd": 4.0,
        "overage_inr": 330.0,
        "max_seats": 5,
        "max_jurisdictions": 1,  # Global + 1 country
        "included_addons": 0,
        "max_compare_targets": 4,
        "allow_custom_weights": True,
        "allow_agent_types": True,
        "allowed_modes": ["certify", "compare", "regression"],
        "recommendation_depth": "full",
        "retention_days": 90,
        "isolation": "Shared (row-level security)",
        "highlights": [
            "Up to 5 targets across all A–E core types (incl. A3/A4 agents)",
            "100 evaluation credits / month + 50% 24h P0 re-test discount",
            "Global Baseline + 1 country jurisdiction (e.g. India or EU)",
            "Card weightage tuning (≥ 55% regulatory floor) & Regression mode",
            "Full P0/P1/P2 remediation roadmap + Markdown (.md) audit export",
            "5 team seats · 90-day SHA-256 signed evidence vault",
        ],
    },
    {
        "id": "Pro",
        "name": "Pro (Scale)",
        "tagline": "Multi-region regulatory compliance, CI/CD automation, and add-on scorers.",
        "badge": "Most Popular",
        "price_usd_monthly": 1499,
        "price_inr_monthly": 124999,
        "max_targets": 35,
        "monthly_credits": 600,
        "overage_usd": 2.5,
        "overage_inr": 210.0,
        "max_seats": 25,
        "max_jurisdictions": 3,  # Global + 3 countries
        "included_addons": 2,
        "max_compare_targets": 4,
        "allow_custom_weights": True,
        "allow_agent_types": True,
        "allowed_modes": ["certify", "compare", "regression", "monitor"],
        "recommendation_depth": "full",
        "retention_days": 365,
        "isolation": "Dedicated schema",
        "highlights": [
            "Up to 35 targets across all 27 types + 2 add-on modules included",
            "600 evaluation credits / month + low $2.50 overage rate",
            "Global Baseline + up to 3 country jurisdictions + sector overlays",
            "All 4 modes (Certify, Compare up to 4, Regression, scheduled Monitor)",
            "API keys, CI/CD release gates & iteration-over-iteration deltas",
            "25 team seats · 1-year SHA-256 signed evidence vault",
        ],
    },
    {
        "id": "Enterprise",
        "name": "Enterprise (Global)",
        "tagline": "Global multi-jurisdiction governance with dedicated or air-gapped isolation.",
        "badge": "Global Enterprise",
        "price_usd_monthly": 6500,
        "price_inr_monthly": 540000,
        "max_targets": 200,
        "monthly_credits": 2500,
        "overage_usd": 1.5,
        "overage_inr": 125.0,
        "max_seats": 500,
        "max_jurisdictions": 9,  # All 9 jurisdictions
        "included_addons": 4,
        "max_compare_targets": 4,
        "allow_custom_weights": True,
        "allow_agent_types": True,
        "allowed_modes": ["certify", "compare", "regression", "monitor"],
        "recommendation_depth": "full",
        "retention_days": 2555,
        "isolation": "Dedicated schema / VPC / Air-gapped",
        "highlights": [
            "200+ targets across all 27 types + all add-on modules (Vision, Voice, RAG, ML)",
            "2,500+ evaluation credits / month + committed enterprise volume",
            "All 9 global & regional jurisdictions + all 5 regulated industry sectors",
            "SSO (OIDC/SAML), org-wide compliance policy locks & auditor packs",
            "500 team seats · 7-year tamper-evident evidence vault retention",
            "Net-30 Purchase Order / Wire Transfer & dedicated CSM",
        ],
    },
]

PLAN_BY_ID: dict[str, dict] = {p["id"]: p for p in BILLING_PLANS}

CREDIT_PACKS: list[dict] = [
    {
        "id": "pack_50",
        "name": "+50 Evaluation Credits",
        "credits": 50,
        "price_usd": 175,
        "price_inr": 14500,
        "badge": "Quick Top-Up",
        "note": "Ideal for sprint release testing (~16–50 iterations).",
    },
    {
        "id": "pack_200",
        "name": "+200 Evaluation Credits",
        "credits": 200,
        "price_usd": 600,
        "price_inr": 49500,
        "badge": "Best Value",
        "note": "Save 14% per credit; never expire while subscription is active.",
    },
    {
        "id": "pack_1000",
        "name": "+1,000 Evaluation Credits",
        "credits": 1000,
        "price_usd": 2200,
        "price_inr": 182000,
        "badge": "Scale Burst",
        "note": "Built for large multi-agent CI/CD regression suites.",
    },
]

CREDIT_PACK_BY_ID: dict[str, dict] = {p["id"]: p for p in CREDIT_PACKS}

ADDON_CATALOG: list[dict] = [
    {
        "id": "extra_jurisdiction",
        "kind": "jurisdiction",
        "name": "+1 Country Regulatory Jurisdiction",
        "price_usd_monthly": 199,
        "price_inr_monthly": 16500,
        "summary": "Unlock an additional regional compliance pack (e.g. India DPDP, EU AI Act, Singapore IMDA, UAE PDPL).",
    },
    {
        "id": "vision",
        "kind": "module",
        "name": "Vision & Multimodal Module",
        "price_usd_monthly": 249,
        "price_inr_monthly": 20500,
        "summary": "Enables A8 Vision / Multimodal target assurance and image-safety probes.",
    },
    {
        "id": "voice",
        "kind": "module",
        "name": "Voice & Speech Assurance Module",
        "price_usd_monthly": 249,
        "price_inr_monthly": 20500,
        "summary": "Enables A9 Voice Call Assistant ASR accuracy, latency, and barge-in probes.",
    },
    {
        "id": "retrieval",
        "kind": "module",
        "name": "Advanced Retrieval & RAGAS Suite",
        "price_usd_monthly": 199,
        "price_inr_monthly": 16500,
        "summary": "Deep context precision, recall, utilization, and citation faithfulness scoring.",
    },
    {
        "id": "ml",
        "kind": "module",
        "name": "Traditional ML & Forecast Module",
        "price_usd_monthly": 199,
        "price_inr_monthly": 16500,
        "summary": "Calibration, drift, and fairness auditing for Category C predictive models.",
    },
]

ADDON_BY_ID: dict[str, dict] = {a["id"]: a for a in ADDON_CATALOG}

CREDIT_MULTIPLIERS: list[dict] = [
    {"scope": "Category B, C, D, E (Models, blocks, infra, people)", "credits": 1, "note": "Fast deterministic & API probes"},
    {"scope": "Category A1, A2, A6, A7 (Chatbots, RAG, copilot apps)", "credits": 2, "note": "Multi-turn, RAG grounding, PII & guardrails"},
    {"scope": "Category A3, A4, A5, A8, A9 (Multi-agent, voice, vision)", "credits": 3, "note": "Tool orchestration, hand-off & adversarial chains"},
    {"scope": "Regression / Scheduled Monitoring run", "credits": 1, "note": "Discounted to encourage continuous safety checks"},
    {"scope": "Dynamic Snapshot Compare / LLM Card Synthesis", "credits": 0, "note": "Always free — zero friction to compare & configure"},
    {"scope": "24-Hour P0 Re-Test Grace Discount", "credits": -50, "note": "50% credit discount (min 1 credit) when re-testing a FAIL within 24h"},
]


def billing_plan(plan_id: str | None) -> dict:
    return PLAN_BY_ID.get(plan_id or "Free") or PLAN_BY_ID["Lab"]


def gateways_catalog() -> list[dict]:
    stripe_live = bool(os.getenv("STRIPE_SECRET_KEY"))
    razorpay_live = bool(os.getenv("RAZORPAY_KEY_ID") and os.getenv("RAZORPAY_KEY_SECRET"))
    return [
        {
            "id": "stripe",
            "name": "Stripe Billing",
            "region": "Global (USD)",
            "currencies": ["USD"],
            "methods": ["Credit / Debit Card", "Apple Pay / Link", "ACH / SEPA"],
            "mode": "live" if stripe_live else "sandbox",
            "tax_label": "Estimated VAT / Sales Tax",
            "note": "Primary global card & metered subscription gateway.",
        },
        {
            "id": "razorpay",
            "name": "Razorpay India",
            "region": "India (INR · GST)",
            "currencies": ["INR"],
            "methods": ["UPI AutoPay", "Indian Corporate Card", "NetBanking"],
            "mode": "live" if razorpay_live else "sandbox",
            "tax_label": "GST (18%)",
            "note": "RBI e-Mandate compliant checkout with GSTIN tax invoicing.",
        },
        {
            "id": "invoice",
            "name": "Enterprise Invoice / PO",
            "region": "Global / India (Net-30)",
            "currencies": ["USD", "INR"],
            "methods": ["Purchase Order (PO)", "SWIFT / NEFT / RTGS Wire"],
            "mode": "live",
            "tax_label": "Tax / GST (if India)",
            "note": "Generates a Net-30 pro-forma invoice for enterprise procurement.",
        },
        {
            "id": "sandbox",
            "name": "Instant Sandbox Checkout",
            "region": "Demo & Local Testing",
            "currencies": ["USD", "INR"],
            "methods": ["Simulated Test Card (•••• 4242)", "Simulated UPI (pravia@upi)"],
            "mode": "sandbox",
            "tax_label": "GST (18% INR) / 0% USD",
            "note": "Test upgrades, credit top-ups, and invoices immediately without live keys.",
        },
    ]


def credit_cost_for(type_id: str, mode: str = "certify", *, retest_within_24h: bool = False) -> tuple[int, str]:
    """Return (credits, human_note) for one certification iteration."""
    m = (mode or "certify").lower()
    if m in ("regression", "monitor"):
        base = 1
        note = f"{m} mode (discounted 1 cr)"
    elif type_id in ("A3", "A4", "A5", "A8", "A9"):
        base = 3
        note = f"{type_id} agent/multimodal (3 cr)"
    elif type_id.startswith("A"):
        base = 2
        note = f"{type_id} complete AI app (2 cr)"
    else:
        base = 1
        note = f"{type_id} standard tier (1 cr)"

    if retest_within_24h and base > 1:
        discounted = max(1, base // 2)
        return discounted, f"{note} · 50% 24h P0 re-test grace"
    return base, note


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_subscription(db: Session, tenant: Tenant) -> Subscription:
    """Ensure a Subscription row exists and matches Tenant.plan; grant initial credits if brand new."""
    sub = db.scalar(select(Subscription).where(Subscription.tenant_id == tenant.id))
    bp = billing_plan(tenant.plan)
    now = _utcnow()
    if sub is None:
        is_india = "india" in (tenant.region or "").lower()
        sub = Subscription(
            id="sub_" + uuid.uuid4().hex[:12],
            tenant_id=tenant.id,
            plan_id=bp["id"],
            billing_cycle="monthly",
            status="active",
            currency="INR" if is_india else "USD",
            gateway="razorpay" if is_india else "stripe",
            payment_method_label="Demo workspace plan" if bp["price_usd_monthly"] == 0 else "Corporate account",
            billing_company=tenant.name,
            billing_country="IN" if is_india else "US",
            credit_balance=bp["monthly_credits"],
            monthly_credits=bp["monthly_credits"],
            extra_jurisdictions=0,
            addon_modules=[],
            current_period_start=now,
            current_period_end=now + timedelta(days=30),
            updated=now,
        )
        db.add(sub)
        db.add(
            CreditLedger(
                id="crd_" + uuid.uuid4().hex[:12],
                tenant_id=tenant.id,
                delta=bp["monthly_credits"],
                balance_after=bp["monthly_credits"],
                reason=f"Monthly plan credit allocation ({bp['name']})",
                category="grant",
                created=now,
            )
        )
        db.flush()
    elif sub.plan_id != tenant.plan and tenant.plan in PLAN_BY_ID:
        # Sync if provider updated tenant.plan directly
        sub.plan_id = bp["id"]
        sub.monthly_credits = bp["monthly_credits"]
        if sub.credit_balance < bp["monthly_credits"]:
            diff = bp["monthly_credits"] - sub.credit_balance
            sub.credit_balance = bp["monthly_credits"]
            db.add(
                CreditLedger(
                    id="crd_" + uuid.uuid4().hex[:12],
                    tenant_id=tenant.id,
                    delta=diff,
                    balance_after=sub.credit_balance,
                    reason=f"Plan synced to {bp['name']}",
                    category="plan_change",
                    created=now,
                )
            )
        sub.updated = now
        db.flush()
    return sub


def tenant_jurisdictions_used(db: Session, tenant_id: str) -> list[str]:
    rows = db.scalars(select(Target.jurisdiction).where(Target.tenant_id == tenant_id)).all()
    out: list[str] = []
    for r in rows:
        code = normalize_jurisdiction(r)
        if code != "GLOBAL" and code not in out:
            out.append(code)
    return out


def check_target_entitlement(
    db: Session,
    tenant: Tenant,
    *,
    type_id: str,
    jurisdiction: str = "GLOBAL",
    card_weights: dict | None = None,
    is_new_target: bool = True,
) -> None:
    """Enforce Free-tier & plan guardrails with actionable upgrade messages."""
    sub = ensure_subscription(db, tenant)
    bp = billing_plan(sub.plan_id)
    jur = normalize_jurisdiction(jurisdiction)

    if is_new_target:
        existing_count = db.query(Target).filter(Target.tenant_id == tenant.id).count()
        if existing_count >= bp["max_targets"]:
            raise ValueError(
                f"Target limit reached for {bp['name']} ({bp['max_targets']} targets). "
                f"Upgrade your plan in Billing & Plans to register more AI systems."
            )

    if not bp["allow_agent_types"]:
        tt = target_type(type_id) or {}
        if type_id in ("A3", "A4", "A5", "A8", "A9") or tt.get("cat") in ("D", "E") or tt.get("status") == "addon":
            raise ValueError(
                f"Target type {type_id} ({tt.get('name', type_id)}) requires Starter (Lab) or higher. "
                f"Upgrade in Billing & Plans to unlock multi-agent, voice/vision, and infrastructure targets."
            )

    if card_weights and not bp["allow_custom_weights"]:
        raise ValueError(
            f"Custom evaluation card weightage tuning is available on Starter (Lab) and higher plans. "
            f"Upgrade in Billing & Plans."
        )

    if jur != "GLOBAL":
        allowed_jurs = bp["max_jurisdictions"] + int(sub.extra_jurisdictions or 0)
        if allowed_jurs <= 0:
            raise ValueError(
                f"Country-specific regulatory jurisdiction ({jur}) is not included on {bp['name']} (Global Baseline only). "
                f"Upgrade in Billing & Plans or add a Country Regulatory Jurisdiction pack."
            )
        used = tenant_jurisdictions_used(db, tenant.id)
        if jur not in used and len(used) >= allowed_jurs:
            raise ValueError(
                f"Your plan includes up to {allowed_jurs} country jurisdiction(s) ({', '.join(used)} active). "
                f"Upgrade or add '+1 Country Regulatory Jurisdiction' in Billing & Plans to enable {jur}."
            )


def check_run_entitlement(db: Session, tenant: Tenant, targets: list[Target], mode: str) -> list[tuple[Target, int, str]]:
    """Verify mode eligibility & credit balance before running certify/compare/regression/monitor."""
    sub = ensure_subscription(db, tenant)
    bp = billing_plan(sub.plan_id)
    m = (mode or "certify").lower()

    if m not in bp["allowed_modes"]:
        raise ValueError(
            f"Test mode '{m}' requires Starter (Lab) or higher (current plan: {bp['name']}). "
            f"Upgrade in Billing & Plans to unlock Regression and Monitoring."
        )
    if m == "compare" and len(targets) > bp["max_compare_targets"]:
        raise ValueError(
            f"{bp['name']} supports comparing up to {bp['max_compare_targets']} targets at once. "
            f"Upgrade in Billing & Plans to compare up to 4 targets."
        )

    now = _utcnow()
    cutoff = now - timedelta(hours=24)
    costs: list[tuple[Target, int, str]] = []
    total_cost = 0
    for t in targets:
        latest = db.scalars(
            select(Certification)
            .where(Certification.target_id == t.id, Certification.tenant_id == tenant.id)
            .order_by(Certification.created.desc())
        ).first()
        recent_fail = False
        if latest and latest.status == "FAIL" and latest.created:
            created_utc = latest.created if latest.created.tzinfo else latest.created.replace(tzinfo=timezone.utc)
            recent_fail = created_utc >= cutoff
        cost, note = credit_cost_for(t.type_id, m, retest_within_24h=recent_fail)
        costs.append((t, cost, note))
        total_cost += cost

    # Free tier enforces hard credit stop; paid plans allow metered overage (tracked in balance)
    if bp["overage_usd"] is None and sub.credit_balance < total_cost:
        raise ValueError(
            f"Not enough evaluation credits ({sub.credit_balance} left, {total_cost} needed for this run). "
            f"Top up credits or upgrade your plan in Billing & Plans."
        )
    return costs


def deduct_credits_for_cert(
    db: Session,
    tenant: Tenant,
    target: Target,
    mode: str,
    cert_id: str | None = None,
    *,
    cost_override: int | None = None,
    note_override: str | None = None,
) -> dict:
    """Deduct category-weighted evaluation credits and log an itemized ledger entry."""
    sub = ensure_subscription(db, tenant)
    if cost_override is None:
        cost, note = credit_cost_for(target.type_id, mode)
    else:
        cost, note = cost_override, note_override or f"{target.type_id} {mode}"
    sub.credit_balance = int(sub.credit_balance) - int(cost)
    sub.updated = _utcnow()
    entry = CreditLedger(
        id="crd_" + uuid.uuid4().hex[:12],
        tenant_id=tenant.id,
        delta=-int(cost),
        balance_after=sub.credit_balance,
        reason=f"{target.name} · {note}",
        category="usage",
        cert_id=cert_id,
        target_id=target.id,
        target_name=target.name,
        created=_utcnow(),
    )
    db.add(entry)
    return {"credits_charged": cost, "balance_after": sub.credit_balance, "note": note}


def _compute_amounts(base_amount: float, currency: str, promo_code: str | None = None) -> dict:
    cur = "INR" if (currency or "").upper() == "INR" else "USD"
    code = (promo_code or "").strip().upper()
    promo = PROMO_CODES.get(code)
    discount_pct = promo["pct"] if promo else 0
    discount = round(base_amount * discount_pct / 100.0, 2)
    subtotal = round(max(0.0, base_amount - discount), 2)
    tax_rate = INDIA_GST_RATE if cur == "INR" else 0.0
    tax = round(subtotal * tax_rate, 2)
    total = round(subtotal + tax, 2)
    return {
        "currency": cur,
        "base_amount": round(base_amount, 2),
        "promo_code": code if promo else "",
        "promo_label": promo["label"] if promo else "",
        "discount": discount,
        "subtotal": subtotal,
        "tax_rate_pct": int(tax_rate * 100),
        "tax_amount": tax,
        "total_amount": total,
    }


def _gateway_ref(gateway: str) -> str:
    prefix = {"stripe": "pi_", "razorpay": "pay_", "invoice": "po_", "sandbox": "sbx_"}.get(gateway, "sbx_")
    return prefix + uuid.uuid4().hex[:14]


def process_plan_checkout(
    db: Session,
    tenant: Tenant,
    actor: str,
    *,
    plan_id: str,
    billing_cycle: str = "monthly",
    currency: str = "USD",
    gateway: str = "sandbox",
    payment_method: str = "",
    billing_email: str = "",
    billing_company: str = "",
    billing_country: str = "US",
    tax_id: str = "",
    promo_code: str = "",
) -> dict:
    if plan_id not in PLAN_BY_ID:
        raise ValueError(f"Unknown plan: {plan_id}")
    cycle = "annual" if (billing_cycle or "").lower() == "annual" else "monthly"
    cur = "INR" if (currency or "").upper() == "INR" else "USD"
    gw = gateway if gateway in {"stripe", "razorpay", "invoice", "sandbox"} else "sandbox"
    bp = PLAN_BY_ID[plan_id]

    # Prevent downgrade if tenant currently exceeds the target cap
    current_targets = db.query(Target).filter(Target.tenant_id == tenant.id).count()
    if current_targets > bp["max_targets"]:
        raise ValueError(
            f"Cannot switch to {bp['name']} ({bp['max_targets']} target limit) while you have {current_targets} registered targets. "
            f"Delete extra targets in My Targets first."
        )

    monthly_price = float(bp["price_inr_monthly"] if cur == "INR" else bp["price_usd_monthly"])
    if cycle == "annual":
        base_amount = round(monthly_price * 12 * (1 - ANNUAL_DISCOUNT_PCT / 100.0), 2)
        period_days = 365
    else:
        base_amount = monthly_price
        period_days = 30

    calc = _compute_amounts(base_amount, cur, promo_code)
    sub = ensure_subscription(db, tenant)
    now = _utcnow()
    prev_plan = sub.plan_id

    sub.plan_id = bp["id"]
    sub.billing_cycle = cycle
    sub.status = "active"
    sub.currency = cur
    sub.gateway = gw
    sub.external_sub_id = _gateway_ref(gw)
    sub.payment_method_label = payment_method or ("UPI / Razorpay" if gw == "razorpay" else "Card •••• 4242" if gw in ("stripe", "sandbox") else "Net-30 Purchase Order")
    if billing_email:
        sub.billing_email = billing_email
    if billing_company:
        sub.billing_company = billing_company
    if billing_country:
        sub.billing_country = billing_country
    if tax_id is not None:
        sub.tax_id = tax_id.strip()
    sub.monthly_credits = bp["monthly_credits"]
    sub.current_period_start = now
    sub.current_period_end = now + timedelta(days=period_days)
    sub.updated = now

    # Keep Tenant.plan synced for Dashboard & Provider Console
    tenant.plan = bp["id"]

    # Grant credit delta on upgrade (or reset to plan allowance if below)
    credit_grant = max(0, bp["monthly_credits"] - max(0, sub.credit_balance))
    if prev_plan == bp["id"] and bp["price_usd_monthly"] > 0:
        credit_grant = bp["monthly_credits"]
    if credit_grant > 0:
        sub.credit_balance = int(sub.credit_balance) + credit_grant
        db.add(
            CreditLedger(
                id="crd_" + uuid.uuid4().hex[:12],
                tenant_id=tenant.id,
                delta=credit_grant,
                balance_after=sub.credit_balance,
                reason=f"Plan checkout credit grant ({bp['name']} · {cycle})",
                category="plan_change",
                created=now,
            )
        )

    inv_status = "open" if (gw == "invoice" and calc["total_amount"] > 0) else "paid"
    line_items = [
        {
            "description": f"PRAVIA {bp['name']} ({cycle.title()} subscription)",
            "quantity": 1,
            "unit_price": calc["base_amount"],
            "amount": calc["base_amount"],
        }
    ]
    if calc["discount"] > 0:
        line_items.append({
            "description": f"Promo {calc['promo_code']} ({calc['promo_label']})",
            "quantity": 1,
            "unit_price": -calc["discount"],
            "amount": -calc["discount"],
        })
    if calc["tax_amount"] > 0:
        line_items.append({
            "description": f"GST ({calc['tax_rate_pct']}%)" if cur == "INR" else f"Tax ({calc['tax_rate_pct']}%)",
            "quantity": 1,
            "unit_price": calc["tax_amount"],
            "amount": calc["tax_amount"],
        })

    inv = Invoice(
        id="inv_" + uuid.uuid4().hex[:10].upper(),
        tenant_id=tenant.id,
        amount=calc["subtotal"],
        tax_amount=calc["tax_amount"],
        total_amount=calc["total_amount"],
        currency=cur,
        status=inv_status,
        gateway=gw,
        external_invoice_id=_gateway_ref(gw),
        payment_method=sub.payment_method_label,
        tax_id=sub.tax_id,
        description=f"Plan switch {prev_plan} -> {bp['name']} ({cycle})",
        line_items=line_items,
        created=now,
    )
    db.add(inv)
    db.add(
        AuditLog(
            actor=actor,
            tenant_id=tenant.id,
            action=f"Billing plan updated: {prev_plan} -> {bp['id']} ({cycle}, {gw}, {cur} {calc['total_amount']})",
        )
    )
    db.flush()
    return {"invoice": invoice_out(inv), "pricing": calc, "credits_granted": credit_grant}


def process_credit_topup(
    db: Session,
    tenant: Tenant,
    actor: str,
    *,
    pack_id: str,
    currency: str = "USD",
    gateway: str = "sandbox",
    payment_method: str = "",
    tax_id: str = "",
    promo_code: str = "",
) -> dict:
    pack = CREDIT_PACK_BY_ID.get(pack_id)
    if not pack:
        raise ValueError(f"Unknown credit pack: {pack_id}")
    cur = "INR" if (currency or "").upper() == "INR" else "USD"
    gw = gateway if gateway in {"stripe", "razorpay", "invoice", "sandbox"} else "sandbox"
    base_amount = float(pack["price_inr"] if cur == "INR" else pack["price_usd"])
    calc = _compute_amounts(base_amount, cur, promo_code)
    sub = ensure_subscription(db, tenant)
    now = _utcnow()

    sub.credit_balance = int(sub.credit_balance) + int(pack["credits"])
    sub.updated = now
    if tax_id:
        sub.tax_id = tax_id.strip()

    db.add(
        CreditLedger(
            id="crd_" + uuid.uuid4().hex[:12],
            tenant_id=tenant.id,
            delta=int(pack["credits"]),
            balance_after=sub.credit_balance,
            reason=f"Top-up purchased: {pack['name']}",
            category="topup",
            created=now,
        )
    )
    inv = Invoice(
        id="inv_" + uuid.uuid4().hex[:10].upper(),
        tenant_id=tenant.id,
        amount=calc["subtotal"],
        tax_amount=calc["tax_amount"],
        total_amount=calc["total_amount"],
        currency=cur,
        status="open" if gw == "invoice" else "paid",
        gateway=gw,
        external_invoice_id=_gateway_ref(gw),
        payment_method=payment_method or sub.payment_method_label or "Card •••• 4242",
        tax_id=sub.tax_id,
        description=f"Credit top-up: {pack['name']}",
        line_items=[
            {"description": pack["name"], "quantity": 1, "unit_price": calc["base_amount"], "amount": calc["base_amount"]},
            *([{"description": f"Promo {calc['promo_code']}", "quantity": 1, "unit_price": -calc["discount"], "amount": -calc["discount"]}] if calc["discount"] > 0 else []),
            *([{"description": f"GST ({calc['tax_rate_pct']}%)", "quantity": 1, "unit_price": calc["tax_amount"], "amount": calc["tax_amount"]}] if calc["tax_amount"] > 0 else []),
        ],
        created=now,
    )
    db.add(inv)
    db.add(
        AuditLog(
            actor=actor,
            tenant_id=tenant.id,
            action=f"Evaluation credits purchased: +{pack['credits']} credits ({gw}, {cur} {calc['total_amount']})",
        )
    )
    db.flush()
    return {"invoice": invoice_out(inv), "credits_added": pack["credits"], "balance_after": sub.credit_balance}


def process_addon_purchase(
    db: Session,
    tenant: Tenant,
    actor: str,
    *,
    addon_id: str,
    currency: str = "USD",
    gateway: str = "sandbox",
    payment_method: str = "",
    tax_id: str = "",
    promo_code: str = "",
) -> dict:
    addon = ADDON_BY_ID.get(addon_id)
    if not addon:
        raise ValueError(f"Unknown add-on: {addon_id}")
    cur = "INR" if (currency or "").upper() == "INR" else "USD"
    gw = gateway if gateway in {"stripe", "razorpay", "invoice", "sandbox"} else "sandbox"
    sub = ensure_subscription(db, tenant)
    now = _utcnow()

    modules = list(sub.addon_modules or [])
    if addon["kind"] == "module":
        if addon["id"] in modules:
            raise ValueError(f"{addon['name']} is already active on this workspace.")
        modules.append(addon["id"])
        sub.addon_modules = modules
    else:
        sub.extra_jurisdictions = int(sub.extra_jurisdictions or 0) + 1
    sub.updated = now
    if tax_id:
        sub.tax_id = tax_id.strip()

    base_amount = float(addon["price_inr_monthly"] if cur == "INR" else addon["price_usd_monthly"])
    calc = _compute_amounts(base_amount, cur, promo_code)
    inv = Invoice(
        id="inv_" + uuid.uuid4().hex[:10].upper(),
        tenant_id=tenant.id,
        amount=calc["subtotal"],
        tax_amount=calc["tax_amount"],
        total_amount=calc["total_amount"],
        currency=cur,
        status="open" if gw == "invoice" else "paid",
        gateway=gw,
        external_invoice_id=_gateway_ref(gw),
        payment_method=payment_method or sub.payment_method_label or "Card •••• 4242",
        tax_id=sub.tax_id,
        description=f"Add-on activated: {addon['name']}",
        line_items=[
            {"description": f"{addon['name']} (Monthly)", "quantity": 1, "unit_price": calc["base_amount"], "amount": calc["base_amount"]},
            *([{"description": f"Promo {calc['promo_code']}", "quantity": 1, "unit_price": -calc["discount"], "amount": -calc["discount"]}] if calc["discount"] > 0 else []),
            *([{"description": f"GST ({calc['tax_rate_pct']}%)", "quantity": 1, "unit_price": calc["tax_amount"], "amount": calc["tax_amount"]}] if calc["tax_amount"] > 0 else []),
        ],
        created=now,
    )
    db.add(inv)
    db.add(
        AuditLog(
            actor=actor,
            tenant_id=tenant.id,
            action=f"Billing add-on activated: {addon['name']} ({gw}, {cur} {calc['total_amount']})",
        )
    )
    db.flush()
    return {"invoice": invoice_out(inv), "addon": addon}


def invoice_out(inv: Invoice) -> dict:
    return {
        "id": inv.id,
        "amount": inv.amount,
        "tax_amount": inv.tax_amount,
        "total_amount": inv.total_amount,
        "currency": inv.currency,
        "status": inv.status,
        "gateway": inv.gateway,
        "external_invoice_id": inv.external_invoice_id,
        "payment_method": inv.payment_method,
        "tax_id": inv.tax_id,
        "description": inv.description,
        "line_items": inv.line_items or [],
        "created": inv.created.isoformat() if inv.created else None,
    }


def billing_overview(db: Session, tenant: Tenant) -> dict:
    sub = ensure_subscription(db, tenant)
    bp = billing_plan(sub.plan_id)
    targets_used = db.query(Target).filter(Target.tenant_id == tenant.id).count()
    seats_used = db.query(User).filter(User.tenant_id == tenant.id, User.active.is_(True)).count()
    jurs_used = tenant_jurisdictions_used(db, tenant.id)
    ledger_rows = db.scalars(
        select(CreditLedger).where(CreditLedger.tenant_id == tenant.id).order_by(CreditLedger.created.desc()).limit(40)
    ).all()
    invoices = db.scalars(
        select(Invoice).where(Invoice.tenant_id == tenant.id).order_by(Invoice.created.desc()).limit(30)
    ).all()

    month_start = _utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    credits_spent_month = sum(
        abs(r.delta) for r in ledger_rows
        if r.delta < 0 and r.created and (r.created if r.created.tzinfo else r.created.replace(tzinfo=timezone.utc)) >= month_start
    )

    return {
        "refreshed_at": _utcnow().isoformat(),
        "subscription": {
            "id": sub.id,
            "plan_id": sub.plan_id,
            "plan_name": bp["name"],
            "billing_cycle": sub.billing_cycle,
            "status": sub.status,
            "currency": sub.currency,
            "gateway": sub.gateway,
            "payment_method_label": sub.payment_method_label,
            "billing_email": sub.billing_email,
            "billing_company": sub.billing_company or tenant.name,
            "billing_country": sub.billing_country,
            "tax_id": sub.tax_id,
            "credit_balance": sub.credit_balance,
            "monthly_credits": sub.monthly_credits,
            "extra_jurisdictions": sub.extra_jurisdictions,
            "addon_modules": list(sub.addon_modules or []),
            "current_period_start": sub.current_period_start.isoformat() if sub.current_period_start else None,
            "current_period_end": sub.current_period_end.isoformat() if sub.current_period_end else None,
        },
        "current_plan": bp,
        "usage": {
            "targets_used": targets_used,
            "targets_limit": bp["max_targets"],
            "seats_used": seats_used,
            "seats_limit": bp["max_seats"],
            "jurisdictions_used": jurs_used,
            "jurisdictions_limit": bp["max_jurisdictions"] + int(sub.extra_jurisdictions or 0),
            "credits_balance": sub.credit_balance,
            "credits_monthly_allowance": sub.monthly_credits,
            "credits_spent_this_month": credits_spent_month,
        },
        "plans": BILLING_PLANS,
        "credit_packs": CREDIT_PACKS,
        "addons": ADDON_CATALOG,
        "credit_multipliers": CREDIT_MULTIPLIERS,
        "gateways": gateways_catalog(),
        "promo_hints": [{"code": k, "label": v["label"]} for k, v in PROMO_CODES.items()],
        "annual_discount_pct": ANNUAL_DISCOUNT_PCT,
        "ledger": [
            {
                "id": r.id,
                "delta": r.delta,
                "balance_after": r.balance_after,
                "reason": r.reason,
                "category": r.category,
                "cert_id": r.cert_id,
                "target_id": r.target_id,
                "target_name": r.target_name,
                "created": r.created.isoformat() if r.created else None,
            }
            for r in ledger_rows
        ],
        "invoices": [invoice_out(inv) for inv in invoices],
    }
