"""Run orchestration: executes agents as a phased DAG.

Phases mirror the six-step journey:
  validate -> (baseline + stress = 'traffic') -> score -> decide
Only agents listed for the use case in catalog.json run (orchestrator and scribe always run).
For production, replace this in-process runner with Temporal workflows (docs/ARCHITECTURE.md)."""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from ..catalog import use_case
from ..config import settings
from ..schemas import RunSpec
from .base import RunContext
from .library import AGENTS

PHASES: dict[str, list[str]] = {
    "validate": ["orchestrator", "suite", "privacy", "connector"],
    "traffic": ["traffic", "telemetry"],
    "score": ["judge", "agenttest", "cost", "roi", "trust", "drift"],
    "decide": ["gate", "scribe"],
}
ALWAYS = {"orchestrator", "scribe", "traffic", "judge", "cost"}


def new_run_id() -> str:
    now = datetime.now(timezone.utc)
    return f"run_{now:%Y-%m-%d}_{now:%H%M%S%f}"[:-3]


def seed_for(spec: RunSpec) -> int:
    if spec.seed is not None:
        return spec.seed
    return int(hashlib.sha256(spec.model_dump_json().encode()).hexdigest()[:8], 16) % 100_000


async def run_pipeline(spec: RunSpec, tenant: dict, actor: str, phases: list[str] | None = None,
                       run_id: str | None = None) -> RunContext:
    uc = use_case(spec.use_case) or {"agents": []}
    allowed = set(uc["agents"]) | ALWAYS
    ctx = RunContext(run_id=run_id or new_run_id(), spec=spec, tenant=tenant, actor=actor, mode=settings.mode, seed=seed_for(spec))
    for phase in phases or list(PHASES):
        for agent_id in PHASES[phase]:
            if agent_id in allowed:
                await AGENTS[agent_id].run(ctx)
    return ctx
