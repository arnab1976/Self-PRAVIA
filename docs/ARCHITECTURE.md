# PRAVIA architecture

PRAVIA is a test and certification centre: tenants register AI systems (targets), PRAVIA tests them with
specialist agents against the pass rules of their target type, and seals the result as a scorecard in the
tenant's own evidence vault. The home page shows this as an animated diagram (`frontend/src/components/CertArch.tsx`).

## Building blocks
| Block | In this repo | Production option |
|---|---|---|
| Experience | `frontend/` (React + TypeScript + Vite), `backend/app/cli.py` | + CI/CD plug-ins |
| API gateway | `backend/app/main.py`, `auth.py` (JWT, roles, quotas, tenant context) | Keycloak / SSO (OIDC, SAML), API gateway |
| Control plane | `agents/certify.py` (orchestrator, classifier, test profile), `data/target_catalog.json` | Temporal workflows, OPA policies |
| Agent execution plane | `agents/privacy.py`, `engine/measure.py`, `adapters/` | Ray / Kubernetes workers, sandboxes per agent |
| Targets under test | anything reachable through an adapter (OpenAI-compatible today) | + vision, voice, retrieval and ML adapters (add-on modules) |
| Scorecard & gate | `engine/scoring.py` (scores, status rules, regression) | same |
| Evidence vault | `models.Certification` + `engine/evidence.py` (SHA-256 seal) | PostgreSQL + RLS, S3 object lock, Sigstore/cosign |

## One certification, step by step
1. **Register** - `POST /api/targets` stores the target with its type, version, endpoint and any stricter rules.
2. **Classify & profile** - the Target Classifier confirms the type; the Test Profile Agent loads its parameters and applies tighten-only overrides.
3. **Screen & connect** - the Privacy Guard masks personal data in test items; the Connector records the version under test.
4. **Measure** - measuring agents produce a value per parameter (simulated or live).
5. **Score & decide** - `build_scorecard()` gives parameter scores, group scores, the overall score and the status; regression mode compares with the last passing scorecard (Regression & Drift Agent).
6. **Seal & store** - the Evidence Scribe seals the scorecard and stores it; the target's latest status is updated.

`POST /api/targets/{id}/certify` runs steps 2-6 and returns the full scorecard with the agent event log.

## Modes
* `PRAVIA_MODE=simulated` (default): deterministic values per target, version and seed - no endpoints needed.
* `PRAVIA_MODE=live`: text targets are called through adapters; accuracy, p95 latency and failure rate are measured.
  Parameters not yet measurable live are recorded as "not measured", never invented.

## Extending
* **New target type**: add it in `tools/build_target_catalog.py` (category, includes/excludes, parameters, decision-tree leaf), run `make catalog`. The exclusivity tests will tell you if two types overlap.
* **New parameter**: add a `P(...)` line to the type; scoring picks it up automatically.
* **New measuring agent**: add it to `data/catalog.json -> platform.agents`, map it in `agents/certify.py::measuring_agent` and `frontend/src/lib/catalog.ts::measuringAgent`.
* **Live measurement for an add-on type**: extend `engine/measure.py::live_values` and add an adapter.
