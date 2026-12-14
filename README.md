# PRAVIA

**Performance, Reliability & Assurance Validation for Inference & Agents**
*Evidence-grade assurance for every AI engine and agent.*

PRAVIA is a multi-tenant AI assurance platform. It runs the same evaluation against any inference engine
(Ollama, vLLM, SGLang, TensorRT-LLM, LMDeploy, Modular MAX, cloud APIs), measures quality, latency under
steady and burst traffic, agent reliability and **cost per acceptable on-time response (CAOR)**, applies
release gates, and produces a signed evidence pack.

This repository is the full-stack application behind the PRAVIA portal prototype:

```
pravia/
├── backend/                 FastAPI API (Python 3.11+)
│   ├── app/
│   │   ├── main.py          app factory, CORS, routers, startup seeding
│   │   ├── config.py        settings from environment
│   │   ├── db.py, models.py SQLAlchemy (SQLite dev / PostgreSQL prod): tenants, users, runs, audit, API keys
│   │   ├── auth.py          JWT, PBKDF2 passwords, provider/tenant roles, tenant context, support view
│   │   ├── schemas.py       Pydantic contracts: RunSpec, TargetRegistration, GateDecision, ...
│   │   ├── catalog.py       loads data/catalog.json (use cases, agents, FR/NFR, engines, tools, plans)
│   │   ├── agents/          14 execution agents + orchestrator (phased DAG)
│   │   ├── adapters/        Engine Adapter SDK (OpenAI-compatible, Ollama, cloud/LiteLLM)
│   │   ├── loadgen/         open-loop Poisson load generator (live mode)
│   │   ├── engine/          simulator (simulated mode), gates, recommendation, evidence sealing
│   │   ├── routers/         auth, catalog, runs, tenant, provider
│   │   ├── seed.py          demo provider, 4 tenants, users, historical runs
│   │   └── cli.py           `pravia` CLI / CI release gate
│   └── tests/               pytest: simulator, auth, tenant isolation, quotas, provider console
├── frontend/                React 18 + TypeScript + Vite web console (same look as the prototype)
│   └── src/
│       ├── pages/landing/   home page + animated solution architecture
│       ├── pages/Login.tsx  provider / tenant sign-in
│       ├── pages/tenant/    dashboard, six-step journey, runs & evidence vault, users & settings
│       ├── pages/provider/  console, tenants, usage & billing, health, audit log
│       ├── pages/reference/ use cases, product, personas, metrics + CAOR calculator, requirements,
│       │                    architecture, engine comparison, agents, tools & tech stack, schemas,
│       │                    execution plan, roadmap, risks
│       ├── components/      shell (sidebar/topbar/search), UI kit, SVG charts
│       └── styles/global.css  design system (ported 1:1 from the prototype)
├── docs/                    ARCHITECTURE, MULTI_TENANCY, AGENTS, API
├── examples/                run_spec.yaml, dataset_sample.jsonl, agent_scenario.json, target_registration.json
├── infra/k8s/               minimal Kubernetes manifests
├── docker-compose.yml       postgres + api + web
├── Makefile                 install / api / web / test / build / seed / sync-catalog / docker
└── .github/workflows/ci.yml backend tests + frontend build (+ optional AI release-gate job)
```

## Quick start (local, no Docker)

Prerequisites: Python 3.11+, Node 20+.

```bash
# 1. backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000              # API + docs: http://localhost:8000/docs

# 2. frontend (new terminal)
cd frontend
npm install
npm run dev                                            # http://localhost:5173
```

The first API start creates `pravia.db` (SQLite) and seeds demo data.

### Demo accounts (password: `demo`)
| Role | Email |
|---|---|
| Provider | admin@pravia.io |
| Tenant - Acme Bank (Enterprise) | admin@acmebank.demo |
| Tenant - MediCore Health (Pro, air-gapped) | admin@medicore.demo |
| Tenant - ShopSphere Retail (Lab) | admin@shopsphere.demo |
| Tenant - InsureNext (suspended) | admin@insurenext.demo |

## Docker

```bash
docker compose up --build      # web http://localhost:8080 · api http://localhost:8000/docs
```

## Tests

```bash
make test        # pytest (14 tests) + TypeScript type-check
```

## Simulated vs live mode

* `PRAVIA_MODE=simulated` (default): the Load & Burst agent uses a deterministic queue model, so the whole
  product works on a laptop. Results are clearly marked as simulated.
* `PRAVIA_MODE=live`: agents call real engines through `app/adapters` with open-loop arrivals
  (`app/loadgen/open_loop.py`). Put real endpoints in the Run Spec, e.g. `examples/run_spec.yaml`:
  ```bash
  ollama serve                                  # or: vllm serve Qwen/Qwen2.5-7B-Instruct
  PRAVIA_MODE=live uvicorn app.main:app --port 8000
  python -m app.cli login --email admin@acmebank.demo
  python -m app.cli run ../examples/run_spec.yaml   # exits 1 if no target passes the gates
  ```

## Where to change things

| I want to... | Edit |
|---|---|
| Change text, use cases, agents, requirements, engines, tools, plans | `backend/app/data/catalog.json`, then `make sync-catalog` |
| Change colours / look | `frontend/src/styles/global.css` (`:root` variables) |
| Change simulated engine behaviour | `catalog.json -> simProfiles`, `backend/app/engine/simulator.py` |
| Change gate rules | `backend/app/engine/gates.py` and `schemas.py::Gates` |
| Add an engine adapter | `backend/app/adapters/registry.py` |
| Add an agent | `backend/app/agents/library.py` + `orchestrator.PHASES` |
| Add a page | `frontend/src/pages/...` + route in `frontend/src/App.tsx` + nav item in `components/Shell.tsx` |

## Production hardening checklist

- [ ] Set a strong `JWT_SECRET`; disable `/api/auth/demo-accounts` and `SEED_DEMO_DATA`
- [ ] PostgreSQL with row-level security (docs/MULTI_TENANCY.md)
- [ ] SSO via Keycloak (OIDC/SAML) instead of local passwords
- [ ] Temporal for durable run workflows; Ray/K8s workers for load generation
- [ ] ClickHouse for per-request metrics; S3/MinIO object lock for evidence
- [ ] Sign evidence packs with Sigstore/cosign; secrets in HashiCorp Vault; PII redaction with Presidio
- [ ] Calibrate any LLM-as-judge against human labels before relying on it
- [ ] Trademark clearance for the PRAVIA name before external launch
