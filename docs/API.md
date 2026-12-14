# API summary (full OpenAPI at http://localhost:8000/docs)

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | /api/auth/login | all | sign in (role, email, password) -> JWT |
| GET | /api/auth/me | signed in | current principal |
| GET | /api/auth/demo-accounts | public (disable in prod) | demo sign-in list |
| GET | /api/catalog | public | use cases, agents, FR/NFR, engines, tools, plans, schemas |
| POST | /api/runs/stage | tenant | run selected phases without persisting |
| POST | /api/runs | tenant | full run, quota-checked, evidence stored |
| GET | /api/runs, /api/runs/{id}, /api/runs/{id}/evidence | tenant | runs and evidence vault |
| GET | /api/tenant/dashboard, /api/tenant/settings | tenant | workspace views |
| POST | /api/tenant/users, /api/tenant/keys | tenant | invite user, create API key |
| GET | /api/provider/overview, tenants, billing, health, audit | provider | provider console |
| POST/PATCH | /api/provider/tenants[/{id}] | provider | create tenant, change plan/status |
| POST | /api/provider/support-view/{id} | provider | audited support view |
| POST | /api/provider/reset-demo | provider | reseed demo data |
