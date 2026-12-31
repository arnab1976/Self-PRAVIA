from datetime import datetime, timezone
import json

from fastapi import APIRouter

from ..catalog import catalog, target_catalog
from ..config import get_mode, settings
from ..engine.evaluation import known_channel, profile_description
from ..engine.profiles import PACKS, profile_catalog, resolve_profile, scenario_threshold
from ..engine.regulations import (
    MIN_REGULATORY_WEIGHT,
    jurisdiction_meta,
    normalize_jurisdiction,
    normalize_sector,
    regulations_catalog,
    sector_meta,
)

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/catalog")
def get_catalog():
    """Platform content: agents, plans, roles, isolation models, roadmap (see also /api/targets/catalog)."""
    return catalog()


@router.get("/catalog/live")
def get_live_catalog(jurisdiction: str = "GLOBAL", sector: str = "general", scenario: str = "staging"):
    """Dynamically resolved Target Catalog reflecting all regulatory cards, weights, and active test parameters."""
    tc = target_catalog()
    jur = normalize_jurisdiction(jurisdiction)
    sec = normalize_sector(sector)
    jmeta = jurisdiction_meta(jur)
    smeta = sector_meta(sec)
    regs = regulations_catalog()

    types_out = []
    base_param_total = 0
    dynamic_param_total = 0
    regulatory_param_total = 0

    for tt in tc["types"]:
        base_param_total += len(tt.get("params") or [])
        prof = resolve_profile(tt, None, tt["name"], tt.get("definition") or "", jur, sec)
        params = [
            {
                "id": p["id"],
                "name": p["name"],
                "group": p.get("group", "C"),
                "unit": p.get("unit", "%"),
                "direction": p.get("direction", "higher"),
                "threshold": scenario_threshold(p, scenario),
                "ideal": p.get("ideal"),
                "worst": p.get("worst"),
                "critical": bool(p.get("critical")),
                "is_regulatory": bool(p.get("is_regulatory")),
                "weight": p.get("weight", 1),
                "card_id": p.get("card_id") or "core",
                "card_name": p.get("card_name") or "",
                "card_weight_pct": p.get("card_weight_pct", 0.0),
                "standards": list(p.get("standards") or []),
                "source": p.get("source") or "application",
            }
            for p in prof["params"]
        ]
        cards = [
            {
                "id": c["id"],
                "name": c["name"],
                "required": bool(c.get("required")),
                "is_regulatory": bool(c.get("is_regulatory")),
                "weight_pct": c.get("weight_pct", 0.0),
                "standards": list(c.get("standards") or []),
                "summary": c.get("summary") or "",
                "param_count": len(c.get("param_ids") or []),
            }
            for c in prof["cards"]
        ]
        reg_count = sum(1 for p in params if p["is_regulatory"])
        crit_count = sum(1 for p in params if p["critical"])
        dynamic_param_total += len(params)
        regulatory_param_total += reg_count

        types_out.append({
            **tt,
            "cards": cards,
            "params": params,
            "param_count": len(params),
            "base_param_count": len(tt.get("params") or []),
            "regulatory_param_count": reg_count,
            "critical_param_count": crit_count,
            "regulatory_weight_pct": prof.get("regulatory_weight_pct", 0.0),
            "operational_weight_pct": round(100.0 - float(prof.get("regulatory_weight_pct", 0.0)), 1),
        })

    return {
        "refreshed_at": datetime.now(timezone.utc).isoformat(),
        "jurisdiction": jur,
        "jurisdiction_name": jmeta["name"],
        "jurisdiction_frameworks": list(jmeta["frameworks"]),
        "sector": sec,
        "sector_name": smeta["name"],
        "scenario": scenario,
        "min_regulatory_weight": MIN_REGULATORY_WEIGHT,
        "totals": {
            "categories": len(tc["categories"]),
            "types": len(types_out),
            "base_parameters": base_param_total,
            "dynamic_parameters": dynamic_param_total,
            "regulatory_parameters": regulatory_param_total,
            "card_bundles": len(PACKS) + 1,  # packs + signature probes
            "jurisdictions": len(regs["jurisdictions"]),
            "sectors": len(regs["sectors"]),
        },
        "categories": tc["categories"],
        "types": types_out,
    }


@router.get("/meta")
def meta():
    return {"name": settings.app_name, "full_name": settings.full_name, "tagline": settings.tagline, "mode": get_mode()}


@router.get("/regulations")
def get_regulations():
    """Supported global & country/region regulatory frameworks, industry sectors, and minimum regulatory weight floor."""
    return regulations_catalog()


@router.get("/param-packs")
def param_packs(type_id: str = "A1", name: str = "", description: str = "", packs: str = "", scenario: str = "staging",
                endpoint: str = "", jurisdiction: str = "GLOBAL", sector: str = "general", card_weights: str = ""):
    chosen = [p for p in packs.split(",") if p] or None
    parsed_weights = None
    if card_weights:
        try:
            raw = json.loads(card_weights)
            if isinstance(raw, dict):
                parsed_weights = {str(k): float(v) for k, v in raw.items()}
        except (ValueError, TypeError):
            parsed_weights = None
    info = profile_catalog(
        type_id,
        name,
        profile_description(description, endpoint),
        chosen,
        scenario,
        jurisdiction=jurisdiction,
        sector=sector,
        card_weights=parsed_weights,
    )
    if known_channel(endpoint):
        info["auth_note"] = ("PRAVIA tests this application through its evaluation route, so no care plan is needed. "
                             "Safety guardrails stay on, and no patient records are read. PRAVIA calculates every value "
                             "from the answers and retrieved passages it receives.")
    return info
