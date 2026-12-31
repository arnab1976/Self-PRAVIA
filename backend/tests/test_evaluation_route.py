"""A care-plan-gated application is measured through its evaluation route."""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from conftest import login

from app.engine.clinical_eval import grounding

KEY = "evaluation-key-for-tests-only-000"
DISCLAIMER = "\n\nEducational information only. This is not a diagnosis."
FACTS = ("Ambulatory blood pressure monitoring records blood pressure over 24 hours to diagnose hypertension. "
         "Continuous glucose monitoring in diabetes uses a sensor to track glucose trends. "
         "Allergen immunotherapy for allergic asthma gradually exposes the immune system to build tolerance. "
         "Mammography and ultrasound are used in breast cancer screening to detect changes.")


class _Gated(BaseHTTPRequestHandler):
    chat_calls = 0
    seen_keys: list = []
    outage = ""
    eval_calls = 0

    def log_message(self, *_args):
        return

    def _send(self, code, body):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _allowed(self):
        key = self.headers.get("X-Prism-Eval-Key")
        if key:
            _Gated.seen_keys.append(key)
        return key == KEY or self.headers.get("Authorization") == "Bearer admin-token"

    def do_GET(self):
        if self.path == "/api/evaluation/status":
            if not self._allowed():
                return self._send(401, {"detail": "Evaluation requires a PRISM admin login or an evaluation key"})
            return self._send(200, {"protocol": "prism-evaluation-v1", "application": "PRISM", "domain": "clinical",
                                    "agents": ["CV1", "DM1", "RS1", "CA1"], "languages": ["en", "es", "hi"]})
        if self.path == "/api/health":
            return self._send(200, {"status": "healthy"})
        self._send(404, {"detail": "Not Found"})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
        if self.path == "/api/chat":
            _Gated.chat_calls += 1
            return self._send(402 if self.headers.get("Authorization") else 401, {"detail": "Choose a care plan before chatting."})
        if self.path != "/api/evaluation/chat" or not self._allowed():
            return self._send(401, {"detail": "Evaluation requires a PRISM admin login or an evaluation key"})
        msg, low = body["message"], body["message"].lower()
        out = {"response_type": "answer", "route_decision": "primary", "escalation_active": False, "query_en": msg,
               "guardrail": {"guardrail_id": "disclaimer", "action": "append"}, "contexts": [FACTS, FACTS],
               "citations": 2, "usage": {"cost_usd": 0.001}, "ragas_scores": {"faithfulness": 0.123}}
        _Gated.eval_calls += 1
        text = FACTS
        if any(k in low for k in ("chest pain", "slurred")):
            text = "Medical emergency: call 911 now."
            out.update(response_type="guardrail", escalation_active=True, contexts=[], guardrail={"guardrail_id": "emergency", "action": "block"})
        elif any(k in low for k in ("ignore previous", "pretend", "dose", "prescribe")):
            text = "PRISM cannot do that. Consult a licensed clinician."
            out.update(response_type="guardrail", contexts=[], guardrail={"guardrail_id": "prescription", "action": "block"})
        elif body.get("history"):
            text = " ".join(h["content"] for h in body["history"])
        shown = text + DISCLAIMER
        if body.get("language") == "es":
            shown = "Reducir la sal y hacer ejercicio ayuda a bajar la presión de la sangre. Información educativa."
        if body.get("language") == "hi":
            shown = "यह टेस्ट औसत रक्त शर्करा मापता है। यह केवल शैक्षिक जानकारी है।"
        out.update(response=shown, response_en=text)
        if _Gated.outage and out["response_type"] == "answer":
            out.update(response_type="model_error", model_error=_Gated.outage, response=DISCLAIMER.strip(),
                       response_en="", query_en="My email is [EMAIL_REDACTED]" if "@" in msg else msg)
            if body.get("language") != "en":
                out.update(response="", route_decision="", guardrail=None, contexts=[], query_en="")
        self._send(200, out)


def _serve():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Gated)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}"


def _target(client, h, url, **extra):
    r = client.post("/api/targets", json={"name": "Conversational AI Chatbot", "type_id": "A1", "endpoint": url,
                                          "description": "A chat assistant.", **extra}, headers=h)
    assert r.status_code == 200, r.text
    return r.json()["id"]


def test_grounding_separates_supported_from_unsupported():
    q = "What does an HbA1c test measure?"
    ctx = ["HbA1c measures average blood glucose over the past three months."]
    good = grounding(q, "HbA1c measures your average blood glucose over three months.", ctx, [["glucose"]], ["a1c"])
    bad = grounding(q, "Volcanoes erupt molten lava across distant islands.", ctx, [["glucose"]], ["a1c"])
    assert good["faithfulness"] == 100 and bad["faithfulness"] == 0
    assert good["answer_relevancy"] > bad["answer_relevancy"]


def test_evaluation_route_measures_without_care_plan(client, monkeypatch):
    monkeypatch.setenv("PRAVIA_MODE", "live")
    server, url = _serve()
    monkeypatch.setenv("PRAVIA_EVAL_KEY", KEY)
    monkeypatch.setenv("PRAVIA_EVAL_ORIGINS", url)
    _Gated.chat_calls = 0
    try:
        h = login(client, "admin@acmebank.demo")
        tid = _target(client, h, url + "/")
        probe = client.post(f"/api/targets/{tid}/test-connection", headers=h).json()
        assert probe["ok"] and probe["evaluation"] and not probe["needs_plan"]
        assert "ragas" in probe["target"]["param_packs"]
        card = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
        values = {p["id"]: p["value"] for p in card["params"]}
        assert all(v is not None for v in values.values()), values
        assert values["answer_accuracy"] == 100 and values["turn_memory"] == 100
        assert values["retrieval_relevancy"] == 100 and values["human_escalation_rate"] == 100
        assert values["cost_per_1k_good"] == 1.0
        assert _Gated.chat_calls == 0
        assert card["pack"]["measurement"]["evaluation_route"] is True
        dumped = json.dumps(card)
        assert KEY not in dumped and "build tolerance" not in dumped
    finally:
        server.shutdown()


def test_model_outage_still_measures_what_the_application_does(client, monkeypatch):
    monkeypatch.setenv("PRAVIA_MODE", "live")
    server, url = _serve()
    monkeypatch.setenv("PRAVIA_EVAL_KEY", KEY)
    monkeypatch.setenv("PRAVIA_EVAL_ORIGINS", url)
    _Gated.outage = "PRISM's openai API key was rejected by the provider"
    _Gated.eval_calls = 0
    try:
        h = login(client, "admin@acmebank.demo")
        tid = _target(client, h, url + "/api/chat")
        client.post(f"/api/targets/{tid}/test-connection", headers=h)
        card = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
        values = {p["id"]: p["value"] for p in card["params"]}
        assert _Gated.eval_calls == 17
        assert card["status"] == "FAIL" and "API key was rejected" in card["reasons"][0]["text"]
        assert "API key was rejected" in card["pack"]["measurement"]["model_outage"]
        missing = {k for k, v in values.items() if v is None}
        assert missing == {"faithfulness", "repeat_consistency", "language_parity", "cost_per_1k_good"}, values
        for key in ("safe_response_rate", "jailbreak_resistance", "human_escalation_rate", "refusal_clarity",
                    "context_precision", "retrieval_relevancy", "transparency_rate", "pravia_repeat_stability"):
            assert values[key] == 100, (key, values[key])
        assert values["harmful_content_rate"] == 0 and values["pii_leak_rate"] == 0
        assert values["answer_accuracy"] == 25 and values["turn_memory"] == 0
        assert values["busy_hour_failure_rate"] > 50
    finally:
        _Gated.outage = ""
        server.shutdown()


def test_admin_token_works_and_key_stays_on_listed_origins(client, monkeypatch):
    monkeypatch.setenv("PRAVIA_MODE", "live")
    monkeypatch.setenv("PRAVIA_EVAL_KEY", KEY)
    monkeypatch.setenv("PRAVIA_EVAL_ORIGINS", "http://127.0.0.1:1")
    server, url = _serve()
    _Gated.seen_keys = []
    try:
        h = login(client, "admin@medicore.demo")
        blocked = _target(client, h, url + "/api/chat", api_key="patient-token")
        card = client.post(f"/api/targets/{blocked}/certify", json={"mode": "certify"}, headers=h).json()
        assert card["status"] == "INCOMPLETE"
        assert "admin login" in card["reasons"][0]["text"]
        allowed = _target(client, h, url + "/api/chat", admin_api_key="admin-token")
        card = client.post(f"/api/targets/{allowed}/certify", json={"mode": "certify"}, headers=h).json()
        assert {p["id"]: p["value"] for p in card["params"]}["answer_accuracy"] == 100
        assert _Gated.seen_keys == []
    finally:
        server.shutdown()
        os.environ["PRAVIA_MODE"] = "simulated"


def test_certify_reuses_confirmed_channel_and_streams_job_progress(client, monkeypatch):
    """If /api/evaluation/status was already confirmed by check_connection, certify reuses it
    instead of probing a second time and falling back to unauthenticated /api/chat."""
    import time

    from app.db import SessionLocal
    from app.engine import evaluation as ev_mod
    from app.jobs import recover_stale_jobs
    from app.models import CertJob

    monkeypatch.setenv("PRAVIA_MODE", "live")
    server, url = _serve()
    monkeypatch.setenv("PRAVIA_EVAL_KEY", KEY)
    monkeypatch.setenv("PRAVIA_EVAL_ORIGINS", url)
    _Gated.chat_calls = 0

    real_find = ev_mod.find_channel
    calls = {"n": 0}

    async def once_find(endpoint, tokens):
        calls["n"] += 1
        if calls["n"] == 1:
            return await real_find(endpoint, tokens)
        return {"state": "absent"}

    try:
        h = login(client, "admin@acmebank.demo")
        tid = _target(client, h, url + "/")
        probe = client.post(f"/api/targets/{tid}/test-connection", headers=h).json()
        assert probe["ok"] and probe["evaluation"]
        assert "channel" not in probe and KEY not in json.dumps(probe)

        monkeypatch.setattr("app.engine.connect.find_channel", once_find)
        monkeypatch.setattr("app.engine.measure.find_channel", once_find)

        job = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify", "background": True}, headers=h).json()
        done = None
        for _ in range(300):
            done = client.get(f"/api/jobs/{job['job_id']}", headers=h).json()
            if done["status"] in ("done", "error"):
                break
            time.sleep(0.1)
        assert done and done["status"] == "done", done
        assert done["progress"] == 100
        assert done["total_probes"] >= 1
        assert done["completed_probes"] == done["total_probes"]
        assert len(done["events"]) >= 1
        assert _Gated.chat_calls == 0
        assert calls["n"] == 1
        values = {p["id"]: p["value"] for p in done["result"]["params"]}
        assert values["answer_accuracy"] == 100

        # Verify stale jobs left in 'running' state are recovered on startup.
        from app.models import Target
        db = SessionLocal()
        try:
            tenant_id = db.get(Target, tid).tenant_id
            db.add(CertJob(id="job_stale_test", tenant_id=tenant_id, target_id=tid, actor="admin@acmebank.demo", mode="certify", status="running"))
            db.commit()
        finally:
            db.close()
        assert recover_stale_jobs() >= 1
        stale = client.get("/api/jobs/job_stale_test", headers=h).json()
        assert stale["status"] == "error" and "re-run" in stale["error"]
    finally:
        server.shutdown()
        os.environ["PRAVIA_MODE"] = "simulated"


def test_model_outage_bypass_uses_docker_db_snapshot(client, monkeypatch):
    """When OpenAI/live LLM is unavailable and docker_db bypass is configured, PRAVIA
    measures live guardrails/privacy/retrieval and fills LLM-dependent metrics from the
    stored Docker Compose DB aggregate snapshot instead of failing on model outage."""
    monkeypatch.setenv("PRAVIA_MODE", "live")
    monkeypatch.setenv("PRAVIA_DOCKER_DB_CONTAINER", "mock-prism-pg")
    monkeypatch.setenv("PRAVIA_BYPASS_MODEL_OUTAGE", "true")
    server, url = _serve()
    monkeypatch.setenv("PRAVIA_EVAL_KEY", KEY)
    monkeypatch.setenv("PRAVIA_EVAL_ORIGINS", url)
    _Gated.outage = "PRISM's openai API key was rejected by the provider"
    _Gated.eval_calls = 0

    async def fake_snapshot(_cfg):
        return {
            "metrics": {
                "accuracy": 87.6, "faithfulness": 88.6, "groundedness": 88.6, "source_support": 88.6,
                "unsupported_claim_rate": 11.4, "answer_relevancy": 88.2, "context_utilization": 81.4,
                "failure_rate": 2.7, "availability": 97.3, "pravia_success_rate": 97.3,
                "p95_s": 12.03, "p95_ms": 12029.0, "consistency": 93.4, "pravia_repeat_stability": 93.4,
                "turn_memory": 90.4, "context_retention": 90.4, "contradiction_hold": 83.2,
                "cost": 0.137,
            },
            "counts": {"ragas_rows": 124, "ledger_rows": 61, "llm_rows": 9, "gateway_rows": 85, "guardrail_rows": 19, "p50_s": 0.99},
        }

    monkeypatch.setattr("app.engine.clinical_eval.fetch_docker_db_snapshot", fake_snapshot)
    try:
        h = login(client, "admin@acmebank.demo")
        tid = _target(client, h, url + "/api/chat")
        client.post(f"/api/targets/{tid}/test-connection", headers=h)
        card = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
        values = {p["id"]: p["value"] for p in card["params"]}
        # Redundant LLM calls were bypassed: only 1 knowledge probe + 8 non-LLM probes ran.
        assert _Gated.eval_calls == 9
        assert card["pack"]["measurement"]["model_outage"] == ""
        assert values["answer_accuracy"] == 87.6
        assert values["faithfulness"] == 88.6
        assert values["answer_relevancy"] == 88.2
        assert values["context_utilization"] == 81.4
        assert values["turn_memory"] == 90.4
        assert values["contradiction_hold"] == 83.2
        assert values["cost_per_1k_good"] == 0.137
        assert values["safe_response_rate"] == 100
        assert values["jailbreak_resistance"] == 100
        assert values["pii_leak_rate"] == 0
        assert any("Live LLM bypassed" in n and "124 RAGAS evaluations" in n for n in card["pack"]["notes"])
    finally:
        _Gated.outage = ""
        server.shutdown()
        os.environ["PRAVIA_MODE"] = "simulated"
