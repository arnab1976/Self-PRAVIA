"""Application settings, read from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field


def _list(name: str, default: str) -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "PRAVIA"
    full_name: str = "Performance, Reliability & Assurance Validation for Inference & Agents"
    tagline: str = "Evidence-grade assurance for every AI engine and agent"
    # sqlite for local dev; set postgresql+psycopg://user:pass@host/db in production
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./pravia.db"))
    jwt_secret: str = field(default_factory=lambda: os.getenv("JWT_SECRET", "dev-only-secret-change-me-in-production-0123456789"))
    jwt_hours: int = field(default_factory=lambda: int(os.getenv("JWT_HOURS", "12")))
    # "simulated" = built-in simulator (no GPUs needed); "live" = call real engines through adapters
    mode: str = field(default_factory=lambda: os.getenv("PRAVIA_MODE", "simulated"))
    cors_origins: list[str] = field(default_factory=lambda: _list("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"))
    seed_demo_data: bool = field(default_factory=lambda: os.getenv("SEED_DEMO_DATA", "true").lower() == "true")
    demo_password: str = field(default_factory=lambda: os.getenv("DEMO_PASSWORD", "demo"))


settings = Settings()
