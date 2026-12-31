# API

Base URL `http://localhost:8000` · interactive docs at `/docs` · all endpoints except auth, health and catalogs need
`Authorization: Bearer <token>`. Providers may add `X-Tenant-View: <tenant_id>` to act in a tenant workspace (audited).

## Auth & platform
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | `{role, email, password}` -> token, role, tenant |
| GET | `/api/health` | liveness and mode |
| GET | `/api/catalog` | platform content: agents, plans, roles, isolation models, roadmap |
| GET | `/api/meta` | name, tagline, mode |

## Tenant workspace
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/tenant/dashboard` | tenant, plan, tests this month, target count, users |
| GET | `/api/tenant/settings` | users, plan, API keys |
| POST | `/api/tenant/users` | invite a user (seat limit) |
| POST | `/api/tenant/keys` | generate an API key (shown once) |

## Provider console
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/provider/overview` | KPIs, tenants, targets by category, recent audit |
| GET / POST | `/api/provider/tenants` | list / create tenants |
| PATCH | `/api/provider/tenants/{id}` | change plan or status |
| POST | `/api/provider/support-view/{id}` | open an audited support view |
| GET | `/api/provider/billing` | tests, add-on tests, overage, invoice per tenant |
| GET | `/api/provider/health` | worker pools, agents, connectors, isolation checks |
| GET | `/api/provider/audit` | audit log (`tenant_id`, `q` filters) |
| POST | `/api/provider/reset-demo` | wipe and reseed demo data |

## Targets, certification & scorecards

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/api/targets/catalog` | any | 5 categories, 27 types, parameters, modes, decision tree |
| GET | `/api/targets` | tenant | registered targets with latest status / score |
| POST | `/api/targets` | tenant | register a target `{name, type_id, version, endpoint, owner, environment, test_items, monitor, overrides}`; plan limit `maxTargets`; overrides may only tighten |
| PATCH / DELETE | `/api/targets/{id}` | tenant | update; delete (409 if scorecards exist) |
| POST | `/api/targets/{id}/certify` | tenant | `{mode: certify|regression|monitor}` → scorecard, agent events, sealed evidence pack |
| POST | `/api/targets/compare` | tenant | `{target_ids: [2-4 ids of one type]}` → ranking and winner (422 if types differ) |
| GET | `/api/certifications` | tenant | filters `target_id, status, category, mode` |
| GET | `/api/certifications/{id}` | tenant | full scorecard + target history |
| GET | `/api/assurance/summary` | tenant | KPIs, status by category, needs-attention list |
| GET | `/api/provider/certifications` | provider | tenant × category matrix, type coverage, recent scorecards (metadata only) |

Certifications and lab runs share the plan's monthly test quota (HTTP 429 when exhausted).
Cross-tenant access to a target or scorecard returns 404.
