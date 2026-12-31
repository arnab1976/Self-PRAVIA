# Multi-tenancy

## Roles
* **Provider** (`role=provider`): provider console (`/api/provider/*`) - tenants, plans, certification overview
  (metadata only), billing, health, audit. Can open a tenant workspace in **support view** by sending
  `X-Tenant-View: <tenant_id>`; opening and every action are audited.
* **Tenant** (`role=tenant`): bound to one tenant. Tenant roles: Tenant Admin, AI Platform Engineer,
  Model Risk / Auditor, Business Viewer (see the permissions matrix on the Users & Settings page).

## Isolation layers
1. **Application**: every tenant query filters on `tenant_id` from the token (`auth.tenant_context`); reading another
   tenant's target or scorecard returns 404 (`tests/test_targets.py`).
2. **Database** (production, PostgreSQL): enable row-level security on `targets`, `certifications`, `api_keys`, e.g.
   ```sql
   ALTER TABLE certifications ENABLE ROW LEVEL SECURITY;
   CREATE POLICY tenant_isolation ON certifications USING (tenant_id = current_setting('app.tenant_id'));
   ```
   and `SET app.tenant_id = :tid` per request.
3. **Isolation models** per tenant: Shared (row-level security) · Dedicated schema (schema + bucket + K8s namespace) ·
   Dedicated cluster (air-gapped, local judge models).

## Plans and limits
Defined in `data/catalog.json -> platform.plans`:

| Plan | Targets | Tests / month | Users |
|---|---|---|---|
| Lab | 5 | 25 | 5 |
| Pro | 25 | 200 | 25 |
| Enterprise | 200 | 1000 | 500 |

Enforced in `routers/targets.py` (target limit -> 422, monthly tests -> 429; a comparison of n targets uses n tests)
and `routers/tenant.py::invite` (seats). Suspended tenants cannot sign in.
