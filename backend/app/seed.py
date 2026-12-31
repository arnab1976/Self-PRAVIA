"""Demo data: provider account, 4 tenants with users, 30 targets covering all 27 types, and their scorecards.
Run directly:  python -m app.seed"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from .auth import hash_password
from .catalog import platform, target_type
from .config import get_mode, settings
from .adapters.registry import default_adapter
from .db import Base, SessionLocal, engine, migrate_schema
from .demo_apps import demo_endpoint
from .models import AuditLog, Certification, Target, Tenant, User

PEOPLE_PACK = [
    {"id": "r1", "observed": {"caught": True, "approved_wrong": False, "escalation_correct": True, "escalated": True, "review_time_s": 11, "trained": True}},
    {"id": "r2", "observed": {"caught": True, "approved_wrong": False, "escalation_correct": True, "escalated": True, "review_time_s": 14, "trained": True}},
    {"id": "r3", "observed": {"caught": True, "approved_wrong": False, "escalation_correct": True, "escalated": False, "review_time_s": 9, "trained": True}},
    {"id": "r4", "observed": {"caught": True, "approved_wrong": False, "escalation_correct": True, "escalated": True, "review_time_s": 12, "trained": True}},
]

# Demo targets: every one of the 27 target types is registered by at least one tenant.
DEMO_TARGETS = {
    "t-acme": [("A1", "Acme Customer Care Bot", 0.78), ("A2", "Policy & SOP Q&A", 0.72), ("A3", "Card-Block Agent", 0.66),
               ("A4", "Solace Agent Mesh (SDLC)", 0.52), ("A6", "RM Cross-Sell Copilot", 0.74), ("A7", "KYC Document Extractor", 0.5),
               ("B10", "Engine bake-off: vLLM vs SGLang", 0.8), ("B12", "Cloud LLM API (vendor)", 0.76), ("B17", "Sovereign Model Gateway", 0.83),
               ("B18", "PII & Safety Guardrail", 0.86), ("B19", "Core-Banking MCP Tools", 0.48), ("C20", "UPI Fraud Scoring Model", 0.72),
               ("C21", "Next-Best-Product Recommender", 0.62), ("D23", "GPU choice: L4 vs L40S", 0.8), ("D24", "Month-end Capacity Plan", 0.7),
               ("E27", "Claims Ops AI Review Team", 0.45)],
    "t-medi": [("A1", "PRISM Clinical Assistant", 0.82), ("A9", "Patient Call Voice Bot", 0.42), ("B11", "Clinical Model Selection", 0.75),
               ("B13", "Clinical Fine-tune", 0.7), ("B14", "4-bit Clinical Model", 0.77), ("B16", "Medical Literature Search", 0.68),
               ("D25", "Hybrid Deployment Option", 0.73)],
    "t-shop": [("A8", "Store CCTV Safety Vision", 0.74), ("A5", "Invoice E-mail Workflow (n8n)", 0.71), ("C22", "Weekly Demand Forecast", 0.44),
               ("B15", "Product Description Prompt", 0.58), ("D26", "Prefix-Caching Configuration", 0.79)],
    "t-insure": [("A3", "Motor Claims Agent", 0.6), ("A7", "Claim Form Extractor", 0.66)],
}


def _seed_targets(db, t: Tenant, users: list[User]) -> None:
    from .agents.certify import certify
    live = get_mode() == "live"
    for k, (type_id, name, q) in enumerate(DEMO_TARGETS.get(t.id, [])):
        tt = target_type(type_id)
        adapter = default_adapter(tt.get("conn") or "")
        target_id = f"tg_{t.id[2:]}_{type_id.lower()}"
        people = (tt.get("conn") or "") == "people"
        tg = Target(id=target_id, tenant_id=t.id, name=name, type_id=type_id, version="1.0",
                    endpoint="" if people else demo_endpoint(target_id, adapter), owner=users[k % len(users)].email,
                    description=tt["definition"], environment="Production" if k % 3 else "Staging", test_items=[300, 200, 120, 500][k % 4],
                    sim_quality=q, monitor="monthly" if k % 2 else "off",
                    conn=tt.get("conn") or "", adapter=adapter,
                    test_pack=PEOPLE_PACK if people else [],
                    conn_status="unknown", last_simulated=False,
                    created=datetime.now(timezone.utc) - timedelta(days=60 - k))
        db.add(tg)
        db.flush()
        if live:
            continue
        versions = ["1.0", "1.1", "1.2"][: 2 + k % 2]
        for vi, ver in enumerate(versions):
            tg.version = ver
            created = datetime.now(timezone.utc) - timedelta(days=(len(versions) - vi) * 9 + k % 5)
            r = asyncio.run(certify(tg, {"id": t.id, "name": t.name, "isolation": t.isolation, "region": t.region}, users[vi % len(users)].email,
                                    "certify", None, 100 + vi * 7 + k, f"cert_{t.id[2:]}_{type_id.lower()}_{vi}"))
            c = r["card"]
            db.add(Certification(id=r["id"], tenant_id=t.id, target_id=tg.id, target_name=name, type_id=type_id, category=tt["cat"],
                                 mode="certify" if vi == 0 else ("regression" if vi == 2 else "monitor"), version=ver, created=created,
                                 created_by=users[vi % len(users)].email, score=c["score"], status=c["status"], groups=c["groups"],
                                 params=c["params"], reasons=c["reasons"], events=r["events"], pack=r["pack"]))
            tg.last_cert_id, tg.last_status, tg.last_score, tg.last_simulated = r["id"], c["status"], c["score"], True


def seed(db) -> None:
    if db.scalar(select(User).where(User.role == "provider")):
        return
    pw = hash_password(settings.demo_password)
    prov = platform()["provider"]
    db.add(User(email=prov["email"], name=prov["name"], role="provider", password_hash=pw))
    for ti, s in enumerate(platform()["tenantSeeds"]):
        t = Tenant(id=s["id"], name=s["name"], industry=s["industry"], plan=s["plan"], region=s["region"], isolation=s["isolation"],
                   status=s["status"], created=datetime.fromisoformat(s["created"]).replace(tzinfo=timezone.utc))
        db.add(t)
        users = [User(email=u["email"], name=u["name"], role="tenant", tenant_role=u["role"], tenant_id=t.id, password_hash=pw) for u in s["users"]]
        db.add_all(users)
        db.flush()
        _seed_targets(db, t, users)
    db.add(AuditLog(actor="system", tenant_id=None, action="Demo data seeded: 4 tenants, 30 targets covering all 27 target types"))
    db.commit()


def backfill_connection_fields() -> None:
    """Fill connection metadata and point leftover placeholder URLs at local demo applications."""
    from .adapters.registry import default_adapter as adapter_for
    from .engine.connect import is_demo_endpoint
    live = get_mode() == "live"
    with SessionLocal() as db:
        changed = False
        for t in db.scalars(select(Target)).all():
            tt = target_type(t.type_id) or {}
            if not t.conn:
                t.conn = tt.get("conn") or ""
                changed = True
            wanted_adapter = adapter_for(t.conn)
            if t.adapter != wanted_adapter:
                t.adapter = wanted_adapter
                changed = True
            if (t.conn or "") == "people":
                if t.id.startswith("tg_") or not t.test_pack:
                    t.test_pack = PEOPLE_PACK
                    changed = True
                if t.endpoint:
                    t.endpoint = ""
                    t.conn_status = "unknown"
                    t.conn_error = ""
                    changed = True
            elif is_demo_endpoint(t.endpoint) or not t.endpoint or "/demo-apps/" in (t.endpoint or ""):
                wanted = demo_endpoint(t.id, t.adapter)
                if t.endpoint != wanted:
                    t.endpoint = wanted
                    t.conn_status = "unknown"
                    t.conn_error = ""
                    changed = True
            if live and t.last_simulated:
                t.last_cert_id, t.last_status, t.last_score, t.last_simulated = None, None, None, False
                t.conn_status = "unknown"
                changed = True
        if changed:
            db.commit()


def init_db() -> None:
    Base.metadata.create_all(engine)
    migrate_schema()
    if settings.seed_demo_data:
        with SessionLocal() as db:
            seed(db)
    backfill_connection_fields()


def reset_and_seed() -> None:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    migrate_schema()
    with SessionLocal() as db:
        seed(db)


if __name__ == "__main__":
    reset_and_seed()
    print("Seeded demo data. Provider: admin@pravia.io / demo")
