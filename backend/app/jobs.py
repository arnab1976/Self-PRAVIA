"""Background certification jobs for live runs that call a real endpoint."""
from __future__ import annotations

import asyncio
import secrets
import threading
from datetime import datetime, timezone

from sqlalchemy import select

from .db import SessionLocal
from .models import CertJob, Target, Tenant

_LOCK = threading.Lock()
_PROGRESS: dict[str, dict] = {}


def new_job_id() -> str:
    return "job_" + secrets.token_hex(8)


def _init_progress(job_id: str) -> None:
    with _LOCK:
        _PROGRESS[job_id] = {
            "progress": 5,
            "stage": "Queued...",
            "completed_probes": 0,
            "total_probes": 0,
            "events": [],
        }


def update_job_progress(
    job_id: str,
    *,
    progress: int | None = None,
    stage: str | None = None,
    completed: int | None = None,
    total: int | None = None,
    event: dict | None = None,
) -> None:
    with _LOCK:
        st = _PROGRESS.setdefault(job_id, {
            "progress": 5,
            "stage": "Running...",
            "completed_probes": 0,
            "total_probes": 0,
            "events": [],
        })
        if progress is not None:
            st["progress"] = max(0, min(99, int(progress)))
        if stage is not None:
            st["stage"] = stage
        if completed is not None:
            st["completed_probes"] = int(completed)
        if total is not None:
            st["total_probes"] = int(total)
        if event is not None:
            st["events"].append(event)


def recover_stale_jobs() -> int:
    """Mark jobs left in queued/running state from a previous server process as interrupted."""
    db = SessionLocal()
    try:
        stale = db.scalars(select(CertJob).where(CertJob.status.in_(("queued", "running")))).all()
        if not stale:
            return 0
        now = datetime.now(timezone.utc)
        for job in stale:
            job.status = "error"
            job.error = "Interrupted by server restart — please re-run"
            job.finished = now
        db.commit()
        return len(stale)
    finally:
        db.close()


def job_out(job: CertJob) -> dict:
    with _LOCK:
        live = _PROGRESS.get(job.id)
        snap = {
            "progress": live["progress"],
            "stage": live["stage"],
            "completed_probes": live["completed_probes"],
            "total_probes": live["total_probes"],
            "events": list(live["events"]),
        } if live else None
    if job.status == "done":
        progress = 100
        stage = "Completed"
    elif job.status == "error":
        progress = snap["progress"] if snap else 0
        stage = job.error or "Failed"
    elif snap:
        progress = snap["progress"]
        stage = snap["stage"]
    else:
        progress = 10 if job.status == "queued" else 20
        stage = "Queued..." if job.status == "queued" else "Running..."
    return {
        "id": job.id,
        "target_id": job.target_id,
        "mode": job.mode,
        "status": job.status,
        "cert_id": job.cert_id,
        "error": job.error,
        "progress": progress,
        "stage": stage,
        "completed_probes": snap["completed_probes"] if snap else 0,
        "total_probes": snap["total_probes"] if snap else 0,
        "events": snap["events"] if snap else [],
        "created": job.created.isoformat(),
        "finished": job.finished.isoformat() if job.finished else None,
    }


async def execute_job(job_id: str) -> None:
    from .routers.targets import persist_certification

    _init_progress(job_id)
    db = SessionLocal()
    try:
        job = db.get(CertJob, job_id)
        if not job:
            return
        job.status = "running"
        db.commit()
        update_job_progress(job_id, progress=8, stage="Checking connection to target...")
        target = db.get(Target, job.target_id)
        tenant = db.get(Tenant, job.tenant_id)
        if not target or not tenant or target.tenant_id != job.tenant_id:
            job.status = "error"
            job.error = "Target not found"
            job.finished = datetime.now(timezone.utc)
            db.commit()
            return
        try:
            def on_progress(**kwargs) -> None:
                update_job_progress(job_id, **kwargs)

            cert = await persist_certification(db, job.actor, tenant, target, job.mode, on_progress=on_progress)
            job.status = "done"
            job.cert_id = cert.id
            job.finished = datetime.now(timezone.utc)
            db.commit()
            update_job_progress(job_id, progress=99, stage="Finalizing scorecard...")
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            job = db.get(CertJob, job_id)
            job.status = "error"
            job.error = str(exc)
            job.finished = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()


def spawn_job(job_id: str) -> None:
    """Run the job on its own loop so it survives request teardown (including TestClient)."""
    _init_progress(job_id)

    def runner() -> None:
        try:
            asyncio.run(execute_job(job_id))
        except Exception as exc:  # noqa: BLE001
            db = SessionLocal()
            try:
                job = db.get(CertJob, job_id)
                if job and job.status not in ("done", "error"):
                    job.status = "error"
                    job.error = str(exc)
                    db.commit()
            finally:
                db.close()

    threading.Thread(target=runner, daemon=True).start()
