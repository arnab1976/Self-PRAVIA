"""PRAVIA command line - run evaluations from a terminal or CI/CD pipeline.

  pravia login --email admin@acmebank.demo --password demo
  pravia run examples/run_spec.yaml            # exits 1 if any gate fails (use as CI gate)
  pravia runs                                  # list runs
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import httpx
import typer
import yaml

app = typer.Typer(help="PRAVIA - Evidence-grade assurance for every AI engine and agent")
TOKEN_FILE = Path.home() / ".pravia_token"
API = os.getenv("PRAVIA_API", "http://localhost:8000")


def _headers() -> dict:
    tok = os.getenv("PRAVIA_TOKEN") or (TOKEN_FILE.read_text().strip() if TOKEN_FILE.exists() else "")
    if not tok:
        typer.echo("Not logged in. Run: pravia login", err=True)
        raise typer.Exit(2)
    return {"Authorization": f"Bearer {tok}"}


@app.command()
def login(email: str = typer.Option(...), password: str = typer.Option(..., prompt=True, hide_input=True), role: str = "tenant"):
    r = httpx.post(f"{API}/api/auth/login", json={"email": email, "password": password, "role": role})
    if r.status_code != 200:
        typer.echo(r.text, err=True)
        raise typer.Exit(1)
    TOKEN_FILE.write_text(r.json()["token"])
    typer.echo(f"Logged in as {r.json()['name']} ({role})")


@app.command()
def run(spec_file: Path, out: Path = typer.Option(Path("evidence_pack.json"), help="Where to save the evidence pack")):
    spec = yaml.safe_load(spec_file.read_text())
    r = httpx.post(f"{API}/api/runs", json=spec, headers=_headers(), timeout=600)
    if r.status_code != 200:
        typer.echo(r.text, err=True)
        raise typer.Exit(1)
    data = r.json()
    out.write_text(json.dumps(data["pack"], indent=2))
    for d in data["decisions"]:
        typer.echo(f"{d['decision']:5}  {d['target']}  {'; '.join(d['reasons'])}")
    typer.echo(f"\n{data['run']['recommendation']}\nEvidence pack -> {out}")
    sys.exit(0 if data["run"]["pass_count"] > 0 else 1)


@app.command()
def runs():
    r = httpx.get(f"{API}/api/runs", headers=_headers())
    for x in r.json():
        typer.echo(f"{x['id']}  {x['use_case']}  {x['pass_count']}/{x['total']} pass  {','.join(x['targets'])}")


if __name__ == "__main__":
    app()
