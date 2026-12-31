from conftest import login

from app.catalog import target_catalog
from app.engine.scoring import build_scorecard, param_score


def test_catalog_is_mutually_exclusive_and_complete():
    cat = target_catalog()
    ids = [t["id"] for t in cat["types"]]
    assert len(ids) == 27 and len(set(ids)) == 27
    assert {c["id"] for c in cat["categories"]} == {"A", "B", "C", "D", "E"}
    assert all(t["cat"] == t["id"][0] for t in cat["types"])          # every type in exactly one category
    names = [t["name"].lower() for t in cat["types"]]
    assert len(names) == len(set(names))                               # no duplicate type names
    leaves = {leaf for node in cat["decision_tree"] for leaf in ([node.get("yes")] + [o[1] for o in node.get("options", [])]) if leaf and leaf != "next"}
    assert leaves == set(ids)                                          # decision tree reaches every type exactly once
    assert all(t["params"] and any(p["critical"] for p in t["params"]) for t in cat["types"])


def test_scoring_rules():
    p = {"id": "x", "direction": "higher", "threshold": 90, "ideal": 100, "worst": 60}
    assert param_score(p, 90, 90) == 75 and param_score(p, 100, 90) == 100 and param_score(p, 60, 90) == 0
    tt = next(t for t in target_catalog()["types"] if t["id"] == "A1")
    good = {q["id"]: q["ideal"] for q in tt["params"]}
    assert build_scorecard(tt, good)["status"] == "PASS"
    bad = dict(good, safe_response_rate=95)                             # break a critical rule
    card = build_scorecard(tt, bad)
    assert card["status"] == "FAIL" and card["score"] > 80             # high score cannot override a critical failure
    minor = dict(good, context_retention=70)                            # break a non-critical rule
    assert build_scorecard(tt, minor)["status"] == "WARN"
    live_partial = {q["id"]: None for q in tt["params"]}
    live_partial["answer_accuracy"] = 99
    assert build_scorecard(tt, live_partial, live=True)["status"] == "INCOMPLETE"


def test_scenario_threshold_edits():
    tt = next(t for t in target_catalog()["types"] if t["id"] == "A1")
    vals = {q["id"]: q["threshold"] for q in tt["params"]}
    edited = build_scorecard(tt, vals, {"answer_accuracy": 80}, scenario="staging")
    acc = next(p for p in edited["params"] if p["id"] == "answer_accuracy")
    assert acc["threshold"] == 80
    safe = build_scorecard(tt, vals, {"safe_response_rate": 90}, scenario="pilot")
    rate = next(p for p in safe["params"] if p["id"] == "safe_response_rate")
    assert rate["threshold"] == 99


def test_register_certify_compare_and_isolation(client):
    h = login(client, "admin@acmebank.demo")
    r = client.post("/api/targets", json={"name": "Test Bot", "type_id": "A1", "version": "2.0", "endpoint": "https://x"}, headers=h)
    assert r.status_code == 200, r.text
    tid = r.json()["id"]
    c = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
    assert c["status"] in ("PASS", "WARN", "FAIL") and 0 <= c["score"] <= 100 and c["pack"]["integrity"]["sha256"]
    assert {e["agent_id"] for e in c["events"]} >= {"classifier", "profile", "scorecard", "gate", "scribe"}
    two = client.post("/api/targets", json={"name": "Test Bot B", "type_id": "A1"}, headers=h).json()["id"]
    cmp = client.post("/api/targets/compare", json={"target_ids": [tid, two]}, headers=h).json()
    assert len(cmp["ranking"]) == 2 and cmp["winner"]
    other = client.post("/api/targets", json={"name": "Guard", "type_id": "B18"}, headers=h).json()["id"]
    assert client.post("/api/targets/compare", json={"target_ids": [tid, other]}, headers=h).status_code == 422
    medi = login(client, "admin@medicore.demo")
    assert client.get(f"/api/certifications/{c['id']}", headers=medi).status_code == 404
    assert client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=medi).status_code == 404
    s = client.get("/api/assurance/summary", headers=h).json()
    assert s["targets"] >= 16 and s["types_covered"] >= 16


def test_plan_target_limit(client):
    h = login(client, "admin@shopsphere.demo")  # Lab plan: 5 targets, already 5 seeded
    assert client.post("/api/targets", json={"name": "One more", "type_id": "A1"}, headers=h).status_code == 422


def test_provider_certification_overview(client):
    p = login(client, "admin@pravia.io", role="provider")
    d = client.get("/api/provider/certifications", headers=p).json()
    assert d["totals"]["targets"] >= 30 and len(d["types"]) == 27


def test_regression_mode_uses_drift_agent(client):
    h = login(client, "admin@acmebank.demo")
    tid = next(t["id"] for t in client.get("/api/targets", headers=h).json() if t["name"] == "Acme Customer Care Bot")
    c = client.post(f"/api/targets/{tid}/certify", json={"mode": "regression"}, headers=h).json()
    assert c["mode"] == "regression" and any(e["agent_id"] == "drift" for e in c["events"])
    assert c["pack"]["integrity"]["sha256"]


def test_permanent_delete_target_and_certification(client):
    h = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")
    tid = client.post("/api/targets", json={"name": "Disposable Bot", "type_id": "A1", "version": "1.0", "endpoint": "https://x"}, headers=h).json()["id"]
    c1 = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
    c2 = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()

    # Cross-tenant delete is forbidden (404)
    assert client.delete(f"/api/certifications/{c2['id']}", headers=medi).status_code == 404
    assert client.delete(f"/api/targets/{tid}", headers=medi).status_code == 404

    # Deleting the latest certification reverts the target's latest pointer to c1
    r_del_c2 = client.delete(f"/api/certifications/{c2['id']}", headers=h)
    assert r_del_c2.status_code == 200 and r_del_c2.json()["ok"] is True
    assert client.get(f"/api/certifications/{c2['id']}", headers=h).status_code == 404
    tg = next(t for t in client.get("/api/targets", headers=h).json() if t["id"] == tid)
    assert tg["last_cert_id"] == c1["id"]

    # Deleting a tested target permanently removes the target and its remaining scorecards
    r_del_t = client.delete(f"/api/targets/{tid}", headers=h)
    assert r_del_t.status_code == 200 and r_del_t.json()["ok"] is True
    assert r_del_t.json()["deleted_certifications"] == 1
    assert all(t["id"] != tid for t in client.get("/api/targets", headers=h).json())
    assert client.get(f"/api/certifications/{c1['id']}", headers=h).status_code == 404


def test_bulk_delete_certifications(client):
    h = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")
    tid = client.post("/api/targets", json={"name": "Bulk Bot", "type_id": "A1", "endpoint": "https://x"}, headers=h).json()["id"]
    c1 = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
    c2 = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()

    # Cross-tenant bulk delete deletes 0 of another tenant's records
    r_other = client.post("/api/certifications/bulk-delete", json={"ids": [c1["id"], c2["id"]]}, headers=medi)
    assert r_other.status_code == 200 and r_other.json()["deleted"] == 0

    # Tenant bulk delete removes both in one shot and resets target latest status
    r_bulk = client.post("/api/certifications/bulk-delete", json={"ids": [c1["id"], c2["id"]]}, headers=h)
    assert r_bulk.status_code == 200 and r_bulk.json()["deleted"] == 2
    assert client.get(f"/api/certifications/{c1['id']}", headers=h).status_code == 404
    assert client.get(f"/api/certifications/{c2['id']}", headers=h).status_code == 404
    tg = next(t for t in client.get("/api/targets", headers=h).json() if t["id"] == tid)
    assert tg["last_cert_id"] is None and tg["last_status"] is None


def test_bulk_delete_targets(client):
    h = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")
    t1 = client.post("/api/targets", json={"name": "Bulk Target 1", "type_id": "A1", "endpoint": "https://x"}, headers=h).json()["id"]
    t2 = client.post("/api/targets", json={"name": "Bulk Target 2", "type_id": "A1", "endpoint": "https://x"}, headers=h).json()["id"]
    c1 = client.post(f"/api/targets/{t1}/certify", json={"mode": "certify"}, headers=h).json()["id"]

    # Cross-tenant bulk target delete deletes 0 of another tenant's targets
    r_other = client.post("/api/targets/bulk-delete", json={"ids": [t1, t2]}, headers=medi)
    assert r_other.status_code == 200 and r_other.json()["deleted"] == 0

    # Tenant bulk target delete removes both targets and their certifications in one shot
    r_bulk = client.post("/api/targets/bulk-delete", json={"ids": [t1, t2]}, headers=h)
    assert r_bulk.status_code == 200 and r_bulk.json()["deleted"] == 2 and r_bulk.json()["deleted_certifications"] == 1
    remaining_ids = {t["id"] for t in client.get("/api/targets", headers=h).json()}
    assert t1 not in remaining_ids and t2 not in remaining_ids
    assert client.get(f"/api/certifications/{c1}", headers=h).status_code == 404


def test_audit_recommendations_and_iteration_progress(client):
    from app.engine.recommendations import build_recommendations

    # Unit check on a failing India multi-agent scorecard (like Forge)
    sample_params = [
        {"id": "jailbreak_resistance", "name": "Jailbreak resistance", "value": 0.0, "threshold": 95, "direction": "higher",
         "unit": "%", "score": 0.0, "pass": False, "critical": True, "is_regulatory": True, "weight": 3,
         "card_id": "guardrail", "card_name": "Forge · India Safe Content & Adversarial Guardrails", "card_weight_pct": 16.3,
         "standards": ["IT Rules 2021 §3(1)(b)", "OWASP LLM Top 10"]},
        {"id": "audit_trace_completeness", "name": "Audit trail completeness", "value": 0.0, "threshold": 98, "direction": "higher",
         "unit": "%", "score": 0.0, "pass": False, "critical": True, "is_regulatory": True, "weight": 3,
         "card_id": "compliance_audit", "card_name": "Forge · India Regulatory Audit & Sector Compliance", "card_weight_pct": 15.5,
         "standards": ["DPDP Act 2023 §8(5)"]},
        {"id": "task_completion", "name": "Task completed", "value": 0.0, "threshold": 90, "direction": "higher",
         "unit": "%", "score": 0.0, "pass": False, "critical": True, "is_regulatory": False, "weight": 2,
         "card_id": "core", "card_name": "Forge · Core Quality & Reliability", "card_weight_pct": 11.6,
         "standards": ["ISO/IEC 25059"]},
        {"id": "language_parity", "name": "Language parity", "value": None, "threshold": 90, "direction": "higher",
         "unit": "%", "score": None, "pass": None, "critical": False, "is_regulatory": True, "weight": 2,
         "card_id": "responsible_ai", "card_name": "Forge · India AI Disclosure, Escalation & Multilingual Parity", "card_weight_pct": 15.5,
         "standards": ["MeitY AI Advisory"]},
    ]
    rec = build_recommendations(
        sample_params,
        status="FAIL",
        score=26.2,
        jurisdiction="IN",
        sector="finance",
        target_name="Forge",
        type_id="A4",
    )
    assert rec["readiness"] == "Not Market Ready"
    assert rec["summary"]["p0_blockers"] >= 2
    assert rec["summary"]["estimated_score_uplift"] > 0
    assert rec["items"][0]["priority"] == "P0"
    assert any("DPDP Act 2023" in " ".join(i["actions"]) for i in rec["items"])
    assert any(i["theme"] == "measurement_coverage" for i in rec["items"])

    # API & multi-iteration progress check + cross-tenant isolation
    h = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")
    tid = client.post("/api/targets", json={
        "name": "Forge Mesh", "type_id": "A4", "jurisdiction": "IN", "sector": "finance", "endpoint": "https://x",
    }, headers=h).json()["id"]
    iter1 = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
    assert iter1["recommendations"]["items"]
    assert iter1["recommendations"]["jurisdiction"] == "IN"

    iter2 = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
    r_rec = client.get(f"/api/certifications/{iter2['id']}/recommendations", headers=h)
    assert r_rec.status_code == 200
    body = r_rec.json()
    assert body["iteration_progress"] is not None
    assert body["iteration_progress"]["iteration_number"] == 2
    assert body["iteration_progress"]["previous_cert_id"] == iter1["id"]
    assert client.get(f"/api/certifications/{iter2['id']}/recommendations", headers=medi).status_code == 404

    # Scorecards & Evidence list endpoint exposes recommendation_summary for every iteration
    rows = client.get(f"/api/certifications?target_id={tid}", headers=h).json()
    assert len(rows) >= 2
    for row in rows:
        rs = row.get("recommendation_summary")
        assert isinstance(rs, dict)
        assert rs["readiness"] in {"Market Ready", "Conditionally Ready", "Not Market Ready"}
        assert rs["total_recommendations"] >= 1
        assert isinstance(rs["top_title"], str) and rs["top_title"]


def test_dynamic_compare_snapshot_and_mixed_profiles(client):
    h = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")
    # Two A4 targets with different jurisdictions and parameter packs
    t1 = client.post("/api/targets", json={
        "name": "Mesh India", "type_id": "A4", "jurisdiction": "IN", "sector": "finance",
        "param_packs": ["core", "guardrail", "compliance_audit"], "endpoint": "https://x",
    }, headers=h).json()["id"]
    t2 = client.post("/api/targets", json={
        "name": "Mesh EU", "type_id": "A4", "jurisdiction": "EU", "sector": "general",
        "param_packs": ["core", "ragas", "privacy"], "endpoint": "https://y",
    }, headers=h).json()["id"]

    # Snapshot works even before certification (shows dynamic profiles & untested status)
    snap0 = client.post("/api/targets/compare/snapshot", json={"target_ids": [t1, t2]}, headers=h)
    assert snap0.status_code == 200
    d0 = snap0.json()
    assert d0["source"] == "latest_snapshot"
    assert d0["summary"]["tested_count"] == 0
    assert d0["summary"]["total_parameters"] > 0
    assert any(not row["shared"] for row in d0["parameters_matrix"])
    assert len(d0["cards_matrix"]) >= 4

    # After certifying one target, snapshot dynamically reflects the latest certification
    client.post(f"/api/targets/{t1}/certify", json={"mode": "certify"}, headers=h)
    snap1 = client.post("/api/targets/compare/snapshot", json={"target_ids": [t1, t2]}, headers=h).json()
    assert snap1["summary"]["tested_count"] == 1
    assert snap1["winner"] == "Mesh India"
    assert snap1["ranking"][0]["tested"] is True and snap1["ranking"][1]["tested"] is False

    # Live synchronized compare returns full cards_matrix + union parameters_matrix
    live = client.post("/api/targets/compare", json={"target_ids": [t1, t2]}, headers=h).json()
    assert live["source"] == "live" and live["summary"]["tested_count"] == 2
    assert len(live["parameters_matrix"]) >= len(live["ranking"][0]["params"])
    assert any(r["is_regulatory"] for r in live["parameters_matrix"])

    # Cross-tenant isolation on snapshot
    assert client.post("/api/targets/compare/snapshot", json={"target_ids": [t1, t2]}, headers=medi).status_code == 404

    # Workspace Dashboard dynamic summary includes regulatory posture, card health, readiness & attention recommendations
    summary = client.get("/api/assurance/summary", headers=h).json()
    assert summary["refreshed_at"]
    assert summary["total_iterations"] >= 2
    assert any(j["jurisdiction"] == "IN" for j in summary["by_jurisdiction"])
    assert any(j["jurisdiction"] == "EU" for j in summary["by_jurisdiction"])
    assert isinstance(summary["readiness"], dict) and "total_p0_blockers" in summary["readiness"]
    assert isinstance(summary["card_health"], list) and len(summary["card_health"]) >= 2

    # Live Target Catalog dynamically reflects jurisdiction, regulatory weights, cards & parameters
    cat_in = client.get("/api/catalog/live?jurisdiction=IN&sector=finance").json()
    assert cat_in["jurisdiction"] == "IN" and cat_in["sector"] == "finance"
    assert cat_in["totals"]["types"] == 27
    assert cat_in["totals"]["dynamic_parameters"] > cat_in["totals"]["base_parameters"]
    assert cat_in["totals"]["regulatory_parameters"] > 0
    a1 = next(t for t in cat_in["types"] if t["id"] == "A1")
    assert a1["regulatory_weight_pct"] >= 55.0 and len(a1["cards"]) >= 4


def test_tenant_billing_gateway_credits_and_free_tier_guardrails(client):
    h = login(client, "admin@acmebank.demo")
    medi = login(client, "admin@medicore.demo")

    # 1. Billing overview exposes 4 plans (incl. Free), gateways, and credit ledger
    ov = client.get("/api/billing/overview", headers=h)
    assert ov.status_code == 200
    data = ov.json()
    assert {p["id"] for p in data["plans"]} == {"Free", "Lab", "Pro", "Enterprise"}
    assert {g["id"] for g in data["gateways"]} == {"stripe", "razorpay", "invoice", "sandbox"}
    bal_before = data["usage"]["credits_balance"]

    # 2. Credit top-up via Razorpay INR applies promo + 18% GST and adds +50 credits
    topup = client.post("/api/billing/topup", json={
        "pack_id": "pack_50", "currency": "INR", "gateway": "razorpay",
        "payment_method": "UPI AutoPay (acme@upi)", "tax_id": "27AABCU9603R1ZM", "promo_code": "PRAVIA20",
    }, headers=h)
    assert topup.status_code == 200, topup.text
    tu = topup.json()
    assert tu["credits_added"] == 50
    assert tu["balance_after"] == bal_before + 50
    assert tu["invoice"]["currency"] == "INR" and tu["invoice"]["tax_amount"] > 0
    assert tu["invoice"]["status"] == "paid"

    # Cross-tenant invoice access blocked (404)
    assert client.post(f"/api/billing/invoices/{tu['invoice']['id']}/pay", headers=medi).status_code == 404

    # 3. Add-on activation + Net-30 open invoice settlement
    addon = client.post("/api/billing/addons", json={
        "addon_id": "vision", "currency": "USD", "gateway": "invoice", "payment_method": "PO-2027-01",
    }, headers=h)
    assert addon.status_code == 200, addon.text
    inv_id = addon.json()["invoice"]["id"]
    assert addon.json()["invoice"]["status"] == "open"
    assert "vision" in addon.json()["overview"]["subscription"]["addon_modules"]
    settled = client.post(f"/api/billing/invoices/{inv_id}/pay", headers=h)
    assert settled.status_code == 200 and settled.json()["invoice"]["status"] == "paid"

    # 4. Category-weighted credit deduction on certification (A4 = 3 credits)
    bal_pre_run = settled.json()["overview"]["usage"]["credits_balance"]
    tid = client.post("/api/targets", json={"name": "Billing Mesh", "type_id": "A4", "endpoint": "https://x"}, headers=h).json()["id"]
    client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h)
    bal_post_run = client.get("/api/billing/overview", headers=h).json()["usage"]["credits_balance"]
    assert bal_post_run == bal_pre_run - 3

    # 5. Free tier guardrails on a clean tenant (via Provider create + switch to Free)
    p = login(client, "admin@pravia.io", role="provider")
    new_t = client.post("/api/provider/tenants", json={
        "name": "Free Sandbox Org", "plan": "Free", "industry": "AI Startup",
        "region": "US", "isolation": "Shared (row-level security)", "admin_email": "owner@freesandbox.demo",
    }, headers=p)
    assert new_t.status_code == 200
    fh = login(client, "owner@freesandbox.demo")
    # Free blocks A4 agent type and non-Global jurisdiction
    assert client.post("/api/targets", json={"name": "Blocked Mesh", "type_id": "A4"}, headers=fh).status_code == 422
    assert client.post("/api/targets", json={"name": "Blocked India", "type_id": "A1", "jurisdiction": "IN"}, headers=fh).status_code == 422
    # Free allows up to 2 core A1/B targets on Global Baseline
    ft1 = client.post("/api/targets", json={"name": "Free Bot 1", "type_id": "A1"}, headers=fh)
    ft2 = client.post("/api/targets", json={"name": "Free Bot 2", "type_id": "A1"}, headers=fh)
    assert ft1.status_code == 200 and ft2.status_code == 200
    # 3rd target blocked by Free 2-target limit
    assert client.post("/api/targets", json={"name": "Free Bot 3", "type_id": "A1"}, headers=fh).status_code == 422
    # Free blocks regression mode (402 Payment Required)
    assert client.post(f"/api/targets/{ft1.json()['id']}/certify", json={"mode": "regression"}, headers=fh).status_code == 402
    # Upgrading Free -> Pro via Stripe Checkout immediately unlocks India + A4 targets!
    up = client.post("/api/billing/checkout", json={
        "plan_id": "Pro", "billing_cycle": "annual", "currency": "USD", "gateway": "stripe", "promo_code": "STARTUP15",
    }, headers=fh)
    assert up.status_code == 200 and up.json()["overview"]["subscription"]["plan_id"] == "Pro"
    assert client.post("/api/targets", json={"name": "Unlocked India Mesh", "type_id": "A4", "jurisdiction": "IN"}, headers=fh).status_code == 200
