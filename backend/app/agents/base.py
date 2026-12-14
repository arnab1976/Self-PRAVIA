"""Agent base class and shared run context."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from ..catalog import agent as agent_meta
from ..schemas import RunSpec


@dataclass
class RunContext:
    run_id: str
    spec: RunSpec
    tenant: dict                      # {"id","name","isolation","region","plan"}
    actor: str
    mode: str = "simulated"           # simulated | live
    seed: int = 1
    items: list[dict] = field(default_factory=list)           # dataset items (after privacy redaction)
    results: list[dict] = field(default_factory=list)         # per-target full results (incl. series)
    decisions: list[dict] = field(default_factory=list)       # gate decisions
    recommendation: str = ""
    best: dict | None = None
    roi: dict = field(default_factory=dict)
    trust: dict = field(default_factory=dict)
    drift: dict = field(default_factory=dict)
    pack: dict = field(default_factory=dict)
    events: list[dict] = field(default_factory=list)
    extras: dict[str, Any] = field(default_factory=dict)

    def emit(self, agent_id: str, message: str, level: str = "info") -> None:
        meta = agent_meta(agent_id) or {"name": agent_id}
        self.events.append({"ts": datetime.now(timezone.utc).isoformat(), "agent_id": agent_id,
                            "agent": meta["name"].replace(" Agent", ""), "message": message, "level": level})


class Agent:
    """Each agent has an id matching catalog.json -> portal.agents[].id."""

    id: str = "base"

    @property
    def meta(self) -> dict:
        return agent_meta(self.id) or {"id": self.id, "name": self.id}

    async def run(self, ctx: RunContext) -> None:  # pragma: no cover - interface
        raise NotImplementedError
