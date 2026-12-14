"""PRAVIA API - Performance, Reliability & Assurance Validation for Inference & Agents.
Run:  uvicorn app.main:app --reload --port 8000     (docs at http://localhost:8000/docs)"""
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routers import auth, catalog, provider, runs, tenant
from .seed import init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    await asyncio.to_thread(init_db)  # seeding runs agent pipelines with asyncio.run
    yield


app = FastAPI(title="PRAVIA API", version="1.0.0", description=f"{settings.full_name} - {settings.tagline}", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

for r in (auth.router, catalog.router, runs.router, tenant.router, provider.router):
    app.include_router(r)


@app.get("/api/health", tags=["meta"])
def health():
    return {"status": "ok", "app": settings.app_name, "mode": settings.mode}
