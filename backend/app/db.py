"""Database engine and session management (SQLAlchemy 2.x)."""
from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

_connect_args = {"check_same_thread": False, "timeout": 30} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=_connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def migrate_schema() -> None:
    """Add columns introduced after the first release. create_all() does not alter existing tables."""
    if not settings.database_url.startswith("sqlite"):
        return
    statements = {
        "targets": {
            "conn": "ALTER TABLE targets ADD COLUMN conn VARCHAR(40) DEFAULT ''",
            "adapter": "ALTER TABLE targets ADD COLUMN adapter VARCHAR(40) DEFAULT 'openai_compat'",
            "model_name": "ALTER TABLE targets ADD COLUMN model_name VARCHAR(200) DEFAULT 'default'",
            "api_key_enc": "ALTER TABLE targets ADD COLUMN api_key_enc TEXT DEFAULT ''",
            "admin_key_enc": "ALTER TABLE targets ADD COLUMN admin_key_enc TEXT DEFAULT ''",
            "test_pack": "ALTER TABLE targets ADD COLUMN test_pack JSON DEFAULT '[]'",
            "conn_status": "ALTER TABLE targets ADD COLUMN conn_status VARCHAR(20) DEFAULT 'unknown'",
            "conn_error": "ALTER TABLE targets ADD COLUMN conn_error TEXT DEFAULT ''",
            "conn_checked_at": "ALTER TABLE targets ADD COLUMN conn_checked_at DATETIME",
            "last_simulated": "ALTER TABLE targets ADD COLUMN last_simulated BOOLEAN DEFAULT 0",
            "param_packs": "ALTER TABLE targets ADD COLUMN param_packs JSON DEFAULT '[]'",
            "scenario": "ALTER TABLE targets ADD COLUMN scenario VARCHAR(20) DEFAULT 'staging'",
            "jurisdiction": "ALTER TABLE targets ADD COLUMN jurisdiction VARCHAR(16) DEFAULT 'GLOBAL'",
            "sector": "ALTER TABLE targets ADD COLUMN sector VARCHAR(32) DEFAULT 'general'",
            "card_weights": "ALTER TABLE targets ADD COLUMN card_weights JSON DEFAULT '{}'",
        }
    }
    with engine.begin() as conn:
        for table, cols in statements.items():
            existing = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({table})")}
            if not existing:
                continue
            added_last_sim = "last_simulated" not in existing
            for name, sql in cols.items():
                if name not in existing:
                    conn.exec_driver_sql(sql)
            if added_last_sim:
                conn.exec_driver_sql("UPDATE targets SET last_simulated = 1 WHERE last_cert_id IS NOT NULL")
