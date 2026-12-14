from conftest import login

SPEC = {"use_case": "UC-01", "targets": [{"key": "vllm"}, {"key": "sglang"}]}


def test_health_and_catalog(client):
    assert client.get("/api/health").json()["status"] == "ok"
    cat = client.get("/api/catalog").json()
    assert len(cat["portal"]["usecases"]) == 8 and len(cat["portal"]["agents"]) == 14


def test_bad_password_rejected(client):
    r = client.post("/api/auth/login", json={"email": "admin@acmebank.demo", "password": "nope", "role": "tenant"})
    assert r.status_code == 401


def test_suspended_tenant_cannot_sign_in(client):
    r = client.post("/api/auth/login", json={"email": "admin@insurenext.demo", "password": "demo", "role": "tenant"})
    assert r.status_code == 403


def test_tenant_dashboard_and_full_run(client):
    h = login(client, "admin@acmebank.demo")
    d = client.get("/api/tenant/dashboard", headers=h).json()
    assert d["tenant"]["id"] == "t-acme" and d["recent_runs"]
    r = client.post("/api/runs", json=SPEC, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["pack"]["integrity"]["sha256"] and len(body["decisions"]) == 2
    assert any(e["agent_id"] == "scribe" for e in body["events"])
    assert client.get(f"/api/runs/{body['run']['id']}", headers=h).status_code == 200


def test_staged_journey(client):
    h = login(client, "admin@acmebank.demo")
    r = client.post("/api/runs/stage", json={"spec": SPEC, "phases": ["validate", "traffic"]}, headers=h)
    assert r.status_code == 200 and len(r.json()["results"]) == 2


def test_tenant_isolation(client):
    acme = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")
    acme_run = client.get("/api/runs", headers=acme).json()[0]["id"]
    assert client.get(f"/api/runs/{acme_run}", headers=medi).status_code == 404
    assert all(r["id"] != acme_run for r in client.get("/api/runs", headers=medi).json())


def test_tenant_cannot_use_provider_console(client):
    h = login(client, "admin@acmebank.demo")
    assert client.get("/api/provider/overview", headers=h).status_code == 403


def test_plan_limits(client):
    h = login(client, "admin@shopsphere.demo")  # Lab plan: 2 targets per run
    r = client.post("/api/runs", json={"use_case": "UC-01", "targets": [{"key": "vllm"}, {"key": "sglang"}, {"key": "ollama"}]}, headers=h)
    assert r.status_code == 422


def test_provider_console_and_support_view(client):
    p = login(client, "admin@pravia.io", role="provider")
    ov = client.get("/api/provider/overview", headers=p).json()
    assert ov["total"] >= 4
    r = client.post("/api/provider/tenants", json={"name": "Nova Insurance", "plan": "Pro", "admin_email": "admin@nova.demo"}, headers=p)
    assert r.status_code == 200
    tid = r.json()["id"]
    assert client.patch(f"/api/provider/tenants/{tid}", json={"plan": "Enterprise"}, headers=p).json()["plan"] == "Enterprise"
    assert client.post(f"/api/provider/support-view/{tid}", headers=p).status_code == 200
    d = client.get("/api/tenant/dashboard", headers={**p, "X-Tenant-View": tid})
    assert d.status_code == 200 and d.json()["tenant"]["name"] == "Nova Insurance"
    assert any("Support view" in a["action"] for a in client.get("/api/provider/audit", headers=p).json())
    for path in ("billing", "health"):
        assert client.get(f"/api/provider/{path}", headers=p).status_code == 200
