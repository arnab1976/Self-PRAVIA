"""Content shared with the frontend.
  data/catalog.json         platform content: agents, plans, roles, isolation models, roadmap, demo tenants
  data/target_catalog.json  5 categories, 27 target types, parameters, pass rules, modes, decision tree
frontend/src/data/ holds copies: run `make sync-catalog` after editing (or `make catalog` to regenerate the target catalog)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).parent / "data"


@lru_cache(maxsize=1)
def catalog() -> dict:
    return json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))


def platform() -> dict:
    return catalog()["platform"]


def plan(plan_id: str) -> dict:
    if plan_id == "Free":
        return {
            "id": "Free",
            "price": "$0 / month",
            "priceNum": 0,
            "maxTargets": 2,
            "runs": 15,
            "users": 2,
            "features": "Free sandbox: up to 2 targets, 15 credits/mo, Global Baseline, core A1/A2/B/C, summary recommendations",
        }
    return next((p for p in platform()["plans"] if p["id"] == plan_id), platform()["plans"][0])


def agent(agent_id: str) -> dict | None:
    return next((a for a in platform()["agents"] if a["id"] == agent_id), None)


@lru_cache(maxsize=1)
def target_catalog() -> dict:
    return json.loads((DATA / "target_catalog.json").read_text(encoding="utf-8"))


def target_type(type_id: str) -> dict | None:
    return next((t for t in target_catalog()["types"] if t["id"] == type_id), None)


def category(cat_id: str) -> dict | None:
    return next((c for c in target_catalog()["categories"] if c["id"] == cat_id), None)
