from fastapi import APIRouter

from ..catalog import catalog
from ..config import settings

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/catalog")
def get_catalog():
    """All reference content: use cases, agents, FR/NFR, layers, engines, tools, phases, plans, schemas."""
    return catalog()


@router.get("/meta")
def meta():
    return {"name": settings.app_name, "full_name": settings.full_name, "tagline": settings.tagline, "mode": settings.mode}
