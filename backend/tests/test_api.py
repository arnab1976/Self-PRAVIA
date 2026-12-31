from conftest import login


def test_health_and_catalog(client):
    assert client.get("/api/health").json()["status"] == "ok"
    cat = client.get("/api/catalog").json()["platform"]
    assert len(cat["agents"]) == 18 and {p["id"] for p in cat["plans"]} == {"Lab", "Pro", "Enterprise"}
    assert "usecases" not in cat  # old engine-lab concept removed


def test_old_lab_endpoints_are_gone(client):
    h = login(client, "admin@acmebank.demo")
    assert client.get("/api/runs", headers=h).status_code == 404


def test_bad_password_rejected(client):
    r = client.post("/api/auth/login", json={"email": "admin@acmebank.demo", "password": "nope", "role": "tenant"})
    assert r.status_code == 401


def test_suspended_tenant_cannot_sign_in(client):
    r = client.post("/api/auth/login", json={"email": "admin@insurenext.demo", "password": "demo", "role": "tenant"})
    assert r.status_code == 403


def test_tenant_dashboard(client):
    h = login(client, "admin@acmebank.demo")
    d = client.get("/api/tenant/dashboard", headers=h).json()
    assert d["tenant"]["id"] == "t-acme" and d["targets"] == 16 and d["plan"]["maxTargets"] == 200


def test_tenant_cannot_use_provider_console(client):
    h = login(client, "admin@acmebank.demo")
    assert client.get("/api/provider/overview", headers=h).status_code == 403


def test_tenant_settings_invite_and_keys(client):
    h = login(client, "admin@medicore.demo")
    assert client.post("/api/tenant/users", json={"name": "Ana", "email": "ana@medicore.demo", "tenant_role": "Business Viewer"}, headers=h).status_code == 200
    assert client.post("/api/tenant/keys", headers=h).json()["key"].startswith("pvk_")
    s = client.get("/api/tenant/settings", headers=h).json()
    assert any(u["email"] == "ana@medicore.demo" for u in s["users"]) and s["keys"]


def test_provider_console_and_support_view(client):
    p = login(client, "admin@pravia.io", role="provider")
    ov = client.get("/api/provider/overview", headers=p).json()
    assert ov["total"] >= 4 and ov["targets"] >= 30 and set(ov["by_category"]) == {"A", "B", "C", "D", "E"}
    r = client.post("/api/provider/tenants", json={"name": "Nova Insurance", "plan": "Pro", "admin_email": "admin@nova.demo"}, headers=p)
    assert r.status_code == 200
    tid = r.json()["id"]
    assert client.patch(f"/api/provider/tenants/{tid}", json={"plan": "Enterprise"}, headers=p).json()["plan"] == "Enterprise"
    assert client.post(f"/api/provider/support-view/{tid}", headers=p).status_code == 200
    d = client.get("/api/tenant/dashboard", headers={**p, "X-Tenant-View": tid})
    assert d.status_code == 200 and d.json()["tenant"]["name"] == "Nova Insurance"
    assert any("Support view" in a["action"] for a in client.get("/api/provider/audit", headers=p).json())
    b = client.get("/api/provider/billing", headers=p).json()
    assert all("tests" in r and "invoice" in r for r in b["rows"])
    h = client.get("/api/provider/health", headers=p).json()
    assert len(h["agents"]) == 18 and h["isolation_checks"]
