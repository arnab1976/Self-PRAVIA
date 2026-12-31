"""PRAVIA command line - certify AI systems from a terminal or a CI/CD pipeline.

  pravia login --email admin@acmebank.demo --password demo
  pravia types                                       # the 27 target types
  pravia targets                                     # your registered targets with latest status
  pravia register examples/target_registration.json  # register a target
  pravia certify "PRISM Clinical Assistant"          # exit code 1 on FAIL -> use as a release gate
  pravia certify tg_acme_a4 --mode regression --fail-on WARN
  pravia compare tg_a tg_b                           # rank 2-4 targets of the same type
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import httpx
import typer

app = typer.Typer(help="PRAVIA - AI test & certification centre")
TOKEN_FILE = Path.home() / ".pravia_token"
API = os.getenv("PRAVIA_API", "http://localhost:8000")
ORDER = {"PASS": 0, "WARN": 1, "INCOMPLETE": 2, "FAIL": 3}


def _headers() -> dict:
    tok = os.getenv("PRAVIA_TOKEN") or (TOKEN_FILE.read_text().strip() if TOKEN_FILE.exists() else "")
    if not tok:
        typer.echo("Not logged in. Run: pravia login", err=True)
        raise typer.Exit(2)
    return {"Authorization": f"Bearer {tok}"}


def _call(method: str, path: str, **kw) -> dict | list:
    r = httpx.request(method, f"{API}{path}", headers=_headers(), timeout=600, **kw)
    if r.status_code >= 400:
        typer.echo(f"Error {r.status_code}: {r.text}", err=True)
        raise typer.Exit(1)
    return r.json()


def _resolve(target: str) -> str:
    """Accept a target id or its exact name."""
    for t in _call("GET", "/api/targets"):
        if target in (t["id"], t["name"]):
            return t["id"]
    typer.echo(f"Target not found: {target}", err=True)
    raise typer.Exit(1)


@app.command()
def login(email: str = typer.Option(...), password: str = typer.Option(..., prompt=True, hide_input=True), role: str = "tenant"):
    r = httpx.post(f"{API}/api/auth/login", json={"email": email, "password": password, "role": role})
    if r.status_code != 200:
        typer.echo(r.text, err=True)
        raise typer.Exit(1)
    TOKEN_FILE.write_text(r.json()["token"])
    typer.echo(f"Logged in as {r.json()['name']} ({role})")


@app.command()
def types():
    """List the 5 categories and 27 target types."""
    tc = httpx.get(f"{API}/api/targets/catalog").json()
    for c in tc["categories"]:
        typer.echo(f"\n{c['id']}  {c['name']}")
        for t in tc["types"]:
            if t["cat"] == c["id"]:
                typer.echo(f"   {t['id']:4} {t['name']:40} {len(t['params'])} parameters{'  (add-on)' if t['status'] == 'addon' else ''}")


@app.command()
def targets():
    """List registered targets with their latest status."""
    for t in _call("GET", "/api/targets"):
        typer.echo(f"{t['id']:22} {t['type_id']:4} {(t['last_status'] or 'NOT TESTED'):10} {str(t['last_score'] or '-'):6} {t['name']}")


@app.command()
def register(file: Path):
    """Register a target from a JSON file (see examples/target_registration.json)."""
    t = _call("POST", "/api/targets", json=json.loads(file.read_text()))
    typer.echo(f"Registered {t['name']} as {t['type_id']} {t['type_name']} -> id {t['id']}")


@app.command()
def certify(target: str, mode: str = typer.Option("certify", help="certify | regression | monitor"),
            fail_on: str = typer.Option("FAIL", help="Exit 1 when the status is this bad or worse: FAIL or WARN"),
            out: Path = typer.Option(None, help="Save the signed scorecard JSON here")):
    """Test a target and print its scorecard. Exits 1 on FAIL (or WARN with --fail-on WARN)."""
    started = _call("POST", f"/api/targets/{_resolve(target)}/certify", json={"mode": mode, "background": True})
    if isinstance(started, dict) and started.get("job_id"):
        job_id = started["job_id"]
        c = None
        for _ in range(300):
            job = _call("GET", f"/api/jobs/{job_id}")
            if job.get("status") == "done":
                c = job.get("result")
                break
            if job.get("status") == "error":
                typer.echo(f"Certification job failed: {job.get('error')}", err=True)
                raise typer.Exit(1)
            import time
            time.sleep(1)
        if not c:
            typer.echo("Certification job timed out", err=True)
            raise typer.Exit(1)
    else:
        c = started
    typer.echo(f"\n{c['target_name']} v{c['version']}  ->  {c['status']}  {c['score']}/100   ({c['id']})")
    for g, s in c["groups"].items():
        typer.echo(f"   {({'C': 'Correct & safe', 'R': 'Reliable', 'F': 'Fast', 'W': 'Worth the money'})[g]:16} {s}")
    for r in c["reasons"]:
        typer.echo(f"   ! {r['text']}")
    path = out or Path(f"scorecard_{c['id']}.json")
    path.write_text(json.dumps(c["pack"], indent=2))
    typer.echo(f"Signed scorecard -> {path}")
    status = c["status"]
    gate = fail_on.upper()
    failed = status in ("FAIL", "INCOMPLETE") or (gate == "WARN" and status == "WARN") or ORDER.get(status, 9) >= ORDER.get(gate, 3)
    sys.exit(1 if failed else 0)


@app.command()
def compare(target_ids: list[str]):
    """Rank 2-4 targets of the same type."""
    res = _call("POST", "/api/targets/compare", json={"target_ids": [_resolve(t) for t in target_ids]})
    for i, c in enumerate(res["ranking"], 1):
        typer.echo(f"{i}. {c['target_name']:40} {c['status']:5} {c['score']}")
    typer.echo(f"Winner: {res['winner']}")


if __name__ == "__main__":
    app()
