"""Product catalog: use cases, agents, requirements, engines, tools, plans, schemas...
Single source of truth shared with the frontend (frontend/src/data/catalog.json is a copy;
run `make sync-catalog` after editing)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

CATALOG_PATH = Path(__file__).parent / "data" / "catalog.json"


@lru_cache(maxsize=1)
def catalog() -> dict:
    return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))


def portal() -> dict:
    return catalog()["portal"]


def sim_profiles() -> dict:
    return catalog()["simProfiles"]


def gpu_profiles() -> list[dict]:
    return catalog()["gpuProfiles"]


def plan(plan_id: str) -> dict:
    for p in portal()["plans"]:
        if p["id"] == plan_id:
            return p
    return portal()["plans"][0]


def use_case(uc_id: str) -> dict | None:
    return next((u for u in portal()["usecases"] if u["id"] == uc_id), None)


def agent(agent_id: str) -> dict | None:
    return next((a for a in portal()["agents"] if a["id"] == agent_id), None)
