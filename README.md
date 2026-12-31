# PRAVIA - AI Test & Certification Centre

**P**erformance, **R**eliability & **A**ssurance **V**alidation for **I**nference & **A**gents
*Evidence-grade assurance for every AI engine and agent.*

PRAVIA is a multi-tenant **test and certification centre for AI systems**. An organisation (tenant) registers any AI
system it has built or bought - a chatbot, a knowledge assistant, an agent, a model, an inference engine, a hardware
choice or a team that uses AI. PRAVIA places it in exactly one of **27 target types**, runs that type's test profile with
**18 specialist agents**, and issues a signed **scorecard**: a score out of 100 and a status of **PASS**,
**PASS WITH WARNINGS** or **FAIL**.

This repository is the full application behind the single-file portal (`PRAVIA_Certification_Portal.html`): same pages,
same look, same rules - but with a real API, database, authentication, tenant isolation and a CLI for CI/CD gates.

---

## What PRAVIA tests

| Category | Target types |
|---|---|
| **A · Complete AI applications** | A1 Conversational assistant · A2 Knowledge Q&A (RAG) · A3 Single autonomous agent · A4 Multi-agent system · A5 AI workflow automation · A6 Copilot · A7 Document AI · A8 Computer vision\* · A9 Voice AI\* |
| **B · Building blocks** | B10 Inference engine · B11 Foundation model selection · B12 Cloud AI service · B13 Fine-tuned model · B14 Compressed model · B15 Prompt version · B16 Retrieval & search\* · B17 AI gateway / router · B18 Guardrail · B19 Agent tool / integration |
| **C · Traditional ML** | C20 Predictive scoring\* · C21 Recommendation engine\* · C22 Forecasting\* |
| **D · Infrastructure & deployment** | D23 Hardware choice · D24 Capacity sizing · D25 Deployment option · D26 Runtime configuration |
| **E · People using AI** | E27 Workforce AI trust |

\* needs an add-on module for live testing (Vision, Voice, Retrieval, ML Prediction); simulated until then.

**Mutually exclusive by design.** Every type has an "includes / excludes" rule, and a decision tree (people → traditional
ML → infrastructure → component → complete application by input, then by main job) reaches each type exactly once.
`backend/tests/test_targets.py` enforces this.

**Four test modes** apply to every type: **Certify** (first full test), **Compare** (2-4 targets of the same type,
ranked), **Regression** (new version vs the last passing scorecard) and **Monitor** (scheduled re-test).

## How a target is scored

| Group | Weight | Question |
|---|---|---|
| Correct & safe | 40% | Is it right and safe? Accuracy, grounding, harmful output, privacy |
| Reliable | 25% | Does it keep working? Failures, timeouts, recovery, consistency |
| Fast | 20% | Is it quick enough? Response time, throughput, peak-hour speed |
| Worth the money | 15% | Is it worth it? Cost per good result, cost against budget |

- Each parameter scores **0** at its worst value, **75** exactly at its pass rule and **100** at its ideal value; critical parameters count double.
- **FAIL** if any critical rule is broken (whatever the score) · **PASS WITH WARNINGS** if only minor rules miss · **PASS** if every rule is met.
- Tenants may make a rule **stricter** for their own target, never looser.
- Regression mode: any newly failing rule, or a critical parameter dropping 5+ points, is a FAIL.

## Pages (identical to the portal)

| Area | Pages |
|---|---|
| Home (no sidebar) | Purpose · What it tests · How it works (animated architecture) · Scorecard · Benefits · Multi-tenant · Roadmap |
| Tenant workspace | Dashboard · Target Catalog · My Targets · Start Journey (Certify) · Scorecards & Evidence · Compare Targets · Users & Settings |
| Provider console | Platform Overview · Tenants · Certifications · Usage & Billing · Platform Health · Audit Log |
| Guide (both roles) | How PRAVIA Works · Agents · Inputs & Outputs |

---

## Quick start (local, no Docker)

Requirements: Python 3.11+, Node 18+.

```bash
make install            # backend + frontend dependencies
make api                # API on http://localhost:8000  (OpenAPI docs: /docs)
make web                # web app on http://localhost:5173
```

Open http://localhost:5173 and click **Start Journey**. Demo accounts (password `demo`):

| Role | Email |
|---|---|
| Provider | admin@pravia.io |
| Acme Bank (Enterprise) | admin@acmebank.demo |
| MediCore Health (Pro) | admin@medicore.demo |
| ShopSphere Retail (Lab) | admin@shopsphere.demo |
| InsureNext (suspended) | admin@insurenext.demo |

The demo data has 30 targets covering all 27 types and 74 scorecards. Reset it from the Provider Console or with `make seed`.

### Docker

```bash
cp .env.example .env
make docker             # API + web (nginx) + PostgreSQL
```

## Simulated vs live mode

`PRAVIA_MODE=simulated` (default) produces realistic, repeatable results from `backend/app/engine/measure.py` - no
endpoints needed. `PRAVIA_MODE=live` calls the target's endpoint through an adapter (`backend/app/adapters`,
OpenAI-compatible: vLLM, SGLang, Ollama, TensorRT-LLM, LMDeploy, Modular MAX, cloud APIs via LiteLLM) and measures
accuracy, latency and failure rate for text targets. Parameters PRAVIA cannot measure live yet are recorded as
**not measured** rather than invented; add-on module types stay simulated and are labelled as such.

## Use PRAVIA as a release gate (CLI)

```bash
cd backend
python -m app.cli login --email admin@acmebank.demo --password demo
python -m app.cli types                                          # the 27 target types
python -m app.cli targets                                        # your targets and latest status
python -m app.cli register ../examples/target_registration.json
python -m app.cli certify "Acme Customer Care Bot" --mode regression   # exit code 1 on FAIL
python -m app.cli compare tg_acme_b10 <another-B10-target-id>
```

See `.github/workflows/ci.yml` for a commented release-gate job.

## Repository layout

```
backend/
  app/
    main.py                  FastAPI app (routers below), seeds demo data on start
    config.py  db.py  auth.py  models.py  schemas.py  seed.py  cli.py
    catalog.py               loads data/catalog.json (platform content) and data/target_catalog.json
    data/catalog.json        agents, plans, roles, isolation models, roadmap, demo tenants, landing examples
    data/target_catalog.json 5 categories, 27 types, 157 parameters, modes, decision tree
    agents/certify.py        certification pipeline (classifier -> profile -> privacy -> connector -> measuring agents -> scorecard -> gate -> scribe)
    agents/privacy.py        Privacy Guard (PII masking of test items)
    engine/scoring.py        parameter scores, group scores, status rules, regression check
    engine/measure.py        simulated and live measurement
    engine/evidence.py       SHA-256 sealing of scorecards
    adapters/                OpenAI-compatible target adapters (live mode)
    routers/                 auth, catalog, targets (register/certify/compare/scorecards), tenant, provider
  tests/                     pytest: catalog exclusivity, scoring, isolation, provider console, regression
frontend/
  src/pages/landing/         home page          src/pages/tenant/   dashboard, catalog, targets, certify, scorecards, settings
  src/pages/provider/        provider console   src/pages/guide/    how it works, agents, inputs & outputs
  src/components/            Shell, Scorecard, CertArch (animated architecture), charts, ui
  src/data/                  copies of the backend catalogs (make sync-catalog)
docs/                        ARCHITECTURE, AGENTS, API, MULTI_TENANCY
examples/                    target registration, certify / compare requests, sample test items, agent scenario
tools/build_target_catalog.py  generator for the target catalog (make catalog)
infra/k8s/pravia.yaml        minimal Kubernetes deployment
```

## Editing guide

| To change | Edit |
|---|---|
| Landing copy, agents, plans, roles, isolation models, roadmap | `backend/app/data/catalog.json`, then `make sync-catalog` |
| Target types, parameters, thresholds, decision tree | `tools/build_target_catalog.py`, then `make catalog` |
| Scoring and status rules | `backend/app/engine/scoring.py` |
| Simulated results | `backend/app/engine/measure.py`; demo targets in `backend/app/seed.py` |
| Look and feel | `frontend/src/styles/global.css` (same design system as the portal) |

## Tests

```bash
make test        # pytest (backend) + TypeScript type-check (frontend)
```
