# Multi-tenancy

## Roles
* **Provider** (`role=provider`): provider console (`/api/provider/*`) - tenants, plans, billing, health, audit.
  Can open a tenant workspace in **support view** by sending `X-Tenant-View: <tenant_id>`; every action is audited.
* **Tenant** (`role=tenant`): bound to one tenant. Tenant roles: Tenant Admin, AI Platform Engineer, Model Risk / Auditor, Business Viewer.

## Isolation layers
1. **Application**: every tenant query filters on `tenant_id` from the token (`auth.tenant_context`); cross-tenant reads return 404 (see `tests/test_api.py::test_tenant_isolation`).
2. **Database** (production, PostgreSQL): enable row-level security, e.g.
   ```sql
   ALTER TABLE runs ENABLE ROW LEVEL SECURITY;
   CREATE POLICY tenant_isolation ON runs USING (tenant_id = current_setting('app.tenant_id'));
   ```
   and `SET app.tenant_id = :tid` per request/session.
3. **Isolation models** per tenant: Shared (RLS) · Dedicated schema (schema + bucket + K8s namespace) · Dedicated cluster (air-gapped, local judge models).

## Plans and quotas
Defined in `catalog.json -> portal.plans`: runs / month, targets per run, user seats. Enforced in `routers/runs.py` (quota),
`agents/library.py::OrchestratorAgent` (targets) and `routers/tenant.py::invite` (seats).
