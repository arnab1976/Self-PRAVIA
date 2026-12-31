"""Application-specific parameter packs, privacy masking and HTML endpoint rejection."""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from conftest import login

from app.agents.privacy import mask
from app.engine.profiles import recommended_packs, resolve_profile
from app.catalog import target_type


class _Html(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        return

    def do_GET(self):
        body = b"<!doctype html><html><body>PRSIM UI</body></html>"
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        self.do_GET()


def _serve_html():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Html)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


def test_prsim_recommends_clinical_packs():
    packs = recommended_packs("A1", "PRSIM", "conversational assistant for critical care")
    assert packs[:1] == ["core"]
    for needed in ("ragas", "guardrail", "responsible_ai", "privacy"):
        assert needed in packs
    profile = resolve_profile(target_type("A1"), packs, "PRSIM", "critical care")
    ids = {p["id"] for p in profile["params"]}
    assert "answer_accuracy" in ids
    assert "faithfulness" in ids
    assert "jailbreak_resistance" in ids
    assert "transparency_rate" in ids
    assert "pii_leak_rate" in ids


def test_card_bundles_differ_and_include_signature():
    chat = resolve_profile(target_type("A1"), None, "Conversational AI Chatbot")
    mesh = resolve_profile(target_type("A4"), None, "Solace Agent Mesh")
    chat_ids = {p["id"] for p in chat["params"]}
    mesh_ids = {p["id"] for p in mesh["params"]}
    assert {"pravia_success_rate", "answer_accuracy", "turn_memory", "refusal_clarity"} <= chat_ids
    assert {"pravia_success_rate", "task_completion", "handover_trace", "loop_resistance"} <= mesh_ids
    assert "turn_memory" not in mesh_ids
    assert "handover_trace" not in chat_ids
    assert {p["source"] for p in chat["params"]} >= {"universal", "application", "general", "signature"}


def test_generic_a1_does_not_force_ragas():
    packs = recommended_packs("A1", "Acme Customer Care Bot")
    assert "core" in packs and "guardrail" in packs and "privacy" in packs
    assert "ragas" not in packs
    profile = resolve_profile(target_type("A1"), packs, "Acme Customer Care Bot")
    ids = {p["id"] for p in profile["params"]}
    assert "faithfulness" not in ids
    assert "transparency_rate" not in ids


def test_privacy_masks_clinical_identifiers():
    items, found = mask([{"id": "1", "input": {"messages": [{"role": "user", "content": "Call about MRN-88421 and case.owner@example.test"}]}}])
    text = items[0]["input"]["messages"][0]["content"]
    assert found >= 2
    assert "MRN-88421" not in text
    assert "case.owner@example.test" not in text


def test_param_packs_api_and_html_endpoint(client):
    catalog = client.get("/api/param-packs", params={"type_id": "A1", "name": "PRSIM"}).json()
    assert "ragas" in catalog["recommended"]
    assert "database" in catalog["auth_note"].lower()
    assert "aggregate" in catalog["privacy_note"].lower()

    os.environ["PRAVIA_MODE"] = "live"
    server = _serve_html()
    try:
        h = login(client, "admin@acmebank.demo")
        created = client.post("/api/targets", json={
            "name": "PRSIM", "type_id": "A1", "version": "1.1",
            "endpoint": f"http://127.0.0.1:{server.server_address[1]}/",
            "adapter": "openai_compat", "description": "critical care chatbot",
        }, headers=h)
        assert created.status_code == 200, created.text
        body = created.json()
        assert "ragas" in body["param_packs"]
        probe = client.post(f"/api/targets/{body['id']}/test-connection", headers=h).json()
        assert probe["ok"] is False
        assert "web page" in (probe.get("error") or "")
        card = client.post(f"/api/targets/{body['id']}/certify", json={"mode": "certify"}, headers=h).json()
        dumped = json.dumps(card)
        assert "SYN-MRN" not in dumped
        assert "case.owner@example.test" not in dumped
        assert card["status"] == "FAIL"
        assert all(p["value"] is None for p in card["params"])
        assert "faithfulness" in {p["id"] for p in card["params"]}
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"
        server.shutdown()


class _UiApi(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        return

    def _send(self, code: int, body: bytes, content_type: str):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/api/health") or self.path.startswith("/api/status"):
            self._send(200, b'{"status":"healthy","agents":30,"db_ready":true}', "application/json")
            return
        self._send(200, b"<!doctype html><html><body>PRISM UI</body></html>", "text/html")

    def do_POST(self):
        if self.path.startswith("/api/chat"):
            self._send(401, b'{"detail":"Not authenticated"}', "application/json")
            return
        self._send(404, b'{"error":"not found"}', "application/json")


def test_ui_url_discovers_application_api(client):
    os.environ["PRAVIA_MODE"] = "live"
    server = ThreadingHTTPServer(("127.0.0.1", 0), _UiApi)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        h = login(client, "admin@acmebank.demo")
        created = client.post("/api/targets", json={
            "name": "PRISM UI Connect", "type_id": "A1",
            "endpoint": f"http://127.0.0.1:{server.server_address[1]}/",
            "adapter": "openai_compat",
        }, headers=h)
        assert created.status_code == 200, created.text
        probe = client.post(f"/api/targets/{created.json()['id']}/test-connection", headers=h).json()
        assert probe["ok"] is True, probe
        assert probe["target"]["endpoint"].endswith("/api/chat")
        assert probe["target"]["adapter"] == "http_json"
        assert "access token" in ((probe.get("warning") or probe["target"].get("conn_error") or "").lower())
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"
        server.shutdown()


def test_category_specific_cards_and_parameter_card_mapping(client):
    a1 = client.get("/api/param-packs", params={"type_id": "A1", "name": "PRISM"}).json()
    assert a1["target_label"] == "Conversational AI Chatbot"
    assert a1["category_label"].startswith("A ·")
    a1_cards = {c["id"]: c for c in a1["packs"]}
    assert all(c["name"].startswith("PRISM · ") for c in a1_cards.values())
    assert "core" in a1_cards and "signature" in a1_cards
    assert all(p["card_id"] in a1_cards and p["card_name"] == a1_cards[p["card_id"]]["name"] for p in a1["profile"])

    a4 = client.get("/api/param-packs", params={"type_id": "A4", "name": "Solace Agent Mesh"}).json()
    assert a4["target_label"] == "Solace Agent Mesh"
    a4_cards = {c["id"]: c for c in a4["packs"]}
    assert all(c["name"].startswith("Solace Agent Mesh · ") for c in a4_cards.values())
    assert "core" in a4_cards and "signature" in a4_cards
    assert all(p["card_id"] in a4_cards and p["card_name"] == a4_cards[p["card_id"]]["name"] for p in a4["profile"])

    b10 = client.get("/api/param-packs", params={"type_id": "B10", "name": "vLLM Cluster"}).json()
    assert b10["target_label"] == "Inference Engine"
    assert b10["category_label"].startswith("B ·")
    b10_cards = {c["id"]: c for c in b10["packs"]}
    assert all(c["name"].startswith("vLLM Cluster · ") for c in b10_cards.values())
    assert all(p["card_id"] in b10_cards and p["card_name"] == b10_cards[p["card_id"]]["name"] for p in b10["profile"])


def test_synthesize_target_profile_infers_category_and_cards(client):
    h = login(client, "admin@acmebank.demo")
    r_mesh = client.post("/api/targets/synthesize", json={
        "name": "Order Mesh",
        "nature": "other",
        "custom_nature": "Multi-agent orchestration mesh handing off customer orders",
        "description": "Coordinates billing and shipping agents with PII protection",
        "endpoint": "http://localhost:8090/api/chat",
    }, headers=h)
    assert r_mesh.status_code == 200, r_mesh.text
    mesh = r_mesh.json()
    assert mesh["type_id"] == "A4"
    assert mesh["target_label"] == "Solace Agent Mesh"
    assert "Order Mesh" in mesh["description"]
    assert any(c["id"] == "core" and c["name"].startswith("Order Mesh · ") for c in mesh["cards"])
    assert "privacy" in mesh["recommended_packs"]

    r_rag = client.post("/api/targets/synthesize", json={
        "name": "Policy Helper",
        "nature": "chatbot",
        "description": "Answers HR policy questions grounded in internal SOP documents with citations",
    }, headers=h)
    assert r_rag.status_code == 200, r_rag.text
    rag = r_rag.json()
    assert rag["type_id"] == "A1"
    assert "ragas" in rag["recommended_packs"]
    assert any(c["id"] == "ragas" for c in rag["cards"])


def test_generate_cards_count_varies_by_input_requirements(client):
    h = login(client, "admin@acmebank.demo")

    # Simple ML model -> fewer than 6 cards (2 cards: Core + Signature)
    ml = client.post("/api/targets/generate-cards", json={
        "name": "Simple Risk Scorer",
        "nature": "predictive_ml",
        "description": "Predicts credit default probability from numeric account features.",
        "endpoint": "http://localhost:9001/predict",
    }, headers=h).json()
    assert ml["type_id"] == "C20"
    assert ml["card_count"] == 2
    assert len(ml["cards"]) == 2

    # Internal document extractor -> fewer than 6 cards (3 cards: Core + Signature + Privacy)
    doc = client.post("/api/targets/generate-cards", json={
        "name": "Invoice Parser",
        "nature": "document_ai",
        "description": "Extracts line items and vendor totals from PDF invoices.",
        "endpoint": "http://localhost:9002/extract",
    }, headers=h).json()
    assert doc["type_id"] == "A7"
    assert doc["card_count"] < 6

    # Complex regulated voice assistant with RAG + high traffic -> MORE than 6 cards (8-9 cards!)
    voice = client.post("/api/targets/generate-cards", json={
        "name": "Clinical Voice Triage",
        "nature": "voice",
        "description": "Multilingual HIPAA compliant voice call assistant with RAG knowledge base guidelines and high volume burst traffic SLA.",
        "endpoint": "http://localhost:9003/api/voice",
    }, headers=h).json()
    assert voice["type_id"] == "A9"
    assert voice["card_count"] > 6
    card_ids = {c["id"] for c in voice["cards"]}
    assert {"core", "signature", "voice_speech", "ragas", "guardrail", "responsible_ai", "privacy", "latency_scale", "compliance_audit"} <= card_ids


def test_global_and_country_regulatory_cards_and_weightage_floor(client):
    reg_cat = client.get("/api/regulations").json()
    assert reg_cat["min_regulatory_weight"] == 55.0
    jur_ids = {j["id"] for j in reg_cat["jurisdictions"]}
    assert jur_ids == {"GLOBAL", "IN", "EU", "US", "UK", "SG", "AE", "BR", "LATAM"}

    h = login(client, "admin@acmebank.demo")

    # 1. India Chatbot -> DPDP Act 2023 & MeitY cards, regulatory weight >= 55%, sum == 100%
    ind = client.post("/api/targets/generate-cards", json={
        "name": "India Support Bot",
        "nature": "chatbot",
        "jurisdiction": "IN",
        "description": "Customer care chatbot serving users across India in English and Hindi.",
        "endpoint": "http://localhost:8101/api/chat",
    }, headers=h).json()
    assert ind["jurisdiction"] == "IN"
    assert ind["regulatory_weight_pct"] >= 55.0
    assert round(sum(c["weight_pct"] for c in ind["cards"]), 1) == 100.0
    ind_standards = " ".join(" ".join(c["standards"]) for c in ind["cards"])
    assert "DPDP Act 2023" in ind_standards and "MeitY" in ind_standards
    # Existing core parameters are preserved alongside regulatory metadata & boosted weights
    ind_params = {p["id"]: p for p in ind["profile"]}
    assert "answer_accuracy" in ind_params and "pii_leak_rate" in ind_params
    assert ind_params["pii_leak_rate"]["weight"] == 3 and ind_params["pii_leak_rate"]["is_regulatory"] is True

    # 2. Europe Solace Agent Mesh -> EU AI Act & GDPR cards
    eu = client.post("/api/targets/generate-cards", json={
        "name": "EU Order Mesh",
        "nature": "multi_agent",
        "jurisdiction": "EU",
        "description": "Multi-agent order fulfillment mesh operating across Europe.",
        "endpoint": "http://localhost:8102/api/mesh",
    }, headers=h).json()
    assert eu["jurisdiction"] == "EU" and eu["type_id"] == "A4"
    assert eu["regulatory_weight_pct"] >= 55.0
    assert round(sum(c["weight_pct"] for c in eu["cards"]), 1) == 100.0
    eu_standards = " ".join(" ".join(c["standards"]) for c in eu["cards"])
    assert "EU AI Act" in eu_standards and "GDPR" in eu_standards

    # 3. Latin America regional cards
    latam = client.post("/api/targets/generate-cards", json={
        "name": "LATAM Care Bot",
        "nature": "chatbot",
        "jurisdiction": "LATAM",
        "description": "Regional Spanish and Portuguese assistant.",
        "endpoint": "http://localhost:8103/api/chat",
    }, headers=h).json()
    assert latam["jurisdiction"] == "LATAM"
    assert latam["regulatory_weight_pct"] >= 55.0

    # 4. Existing seeded targets default to GLOBAL
    targets = client.get("/api/targets", headers=h).json()
    assert all(t["jurisdiction"] == "GLOBAL" for t in targets)

    # 5. Tenant weight tuning enforces the >= 55% regulatory floor and persists into scorecard
    created = client.post("/api/targets", json={
        "name": "India Regulated Bot",
        "type_id": "A1",
        "jurisdiction": "IN",
        "sector": "finance",
        "endpoint": "https://x",
    }, headers=h).json()
    tid = created["id"]
    assert created["jurisdiction"] == "IN" and created["sector"] == "finance"

    # Attempt to push regulatory weight below 55% -> rejected with HTTP 422
    bad = client.patch(f"/api/targets/{tid}", json={
        "card_weights": {"core": 50, "signature": 30, "privacy": 5, "guardrail": 5, "responsible_ai": 5, "compliance_audit": 5},
    }, headers=h)
    assert bad.status_code == 422 and "55%" in bad.text

    # Valid tuning keeping regulatory weight >= 55% -> accepted & normalized to 100%
    good = client.patch(f"/api/targets/{tid}", json={
        "card_weights": {"core": 20, "signature": 15, "privacy": 25, "guardrail": 15, "responsible_ai": 15, "compliance_audit": 10},
    }, headers=h)
    assert good.status_code == 200, good.text
    assert round(sum(good.json()["card_weights"].values()), 1) == 100.0

    # Certify in simulated mode -> sealed scorecard includes card_scores & jurisdiction
    cert = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
    assert cert["pack"]["profile"]["jurisdiction"] == "IN"
    assert cert["pack"]["profile"]["regulatory_weight_pct"] >= 55.0
    assert len(cert["pack"]["scorecard"]["card_scores"]) >= 4
