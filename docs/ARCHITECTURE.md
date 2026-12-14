# PRAVIA architecture

PRAVIA (Performance, Reliability & Assurance Validation for Inference & Agents) sits **beside** inference.
It drives traffic at whatever serves a model, scores what comes back, and records signed evidence.

## Five layers
| Layer | In this repo | Production target |
|---|---|---|
| 1 Experience | `frontend/` (React + TS + Vite), `backend/app/cli.py` | Next.js console, CI plug-ins |
| 2 Control plane | `backend/app/main.py`, `auth.py`, `routers/`, `agents/orchestrator.py`, `engine/gates.py` | Keycloak, Temporal, OPA |
| 3 Execution plane | `backend/app/agents/library.py`, `loadgen/open_loop.py`, `engine/simulator.py` | Ray / K8s workers, Docker sandboxes |
| 4 Targets | `backend/app/adapters/` (OpenAI-compatible base covers vLLM, SGLang, TensorRT-LLM, LMDeploy, MAX, Ollama, LiteLLM) | + engine-specific telemetry |
| 5 Data & evidence | SQLAlchemy models (`models.py`), sealed evidence packs | PostgreSQL + RLS, ClickHouse, S3 object lock, cosign |

## Request flow
1. User signs in (`POST /api/auth/login`) -> JWT with role + tenant.
2. Journey calls `POST /api/runs/stage` for validate / traffic / score phases (nothing persisted).
3. Decide calls `POST /api/runs` -> full pipeline, quota check, gates, evidence pack, audit entry.
4. Everything tenant-owned is filtered by `tenant_id` (`auth.tenant_context`).

## Modes
* `PRAVIA_MODE=simulated` (default) - deterministic queue model, no GPUs needed.
* `PRAVIA_MODE=live` - real HTTP calls through adapters with open-loop Poisson arrivals; register real URLs in the Run Spec targets.

## Extending
* **New engine**: add a key to `adapters/registry.py::ENGINE_DEFAULTS` (+ profile in `catalog.json -> simProfiles` for simulation).
* **New scorer**: extend `agents/library.py::score_text` or plug DeepEval / Ragas into `QualityJudgeAgent`.
* **New agent**: subclass `Agent`, add to `AGENTS`, add its id to a phase in `orchestrator.PHASES` and to the catalog.
* **Durable workflows**: replace `run_pipeline` with a Temporal workflow whose activities are the agents.
