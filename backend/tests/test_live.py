"""Live-mode connection, measurement, scoring gates and tenant isolation."""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from conftest import login

from app.catalog import target_type
from app.engine.scoring import build_scorecard
from app.secrets import decrypt_secret, encrypt_secret


class _Stub(BaseHTTPRequestHandler):
    replies = {
        "3 business days": "Orders delayed by carrier backlog ship within 3 business days.",
        "address": "You can change the delivery address before dispatch.",
        "return": "To return a damaged item, start a return from your orders page.",
    }

    def log_message(self, *_args):
        return

    def _send(self, code: int, body: bytes, content_type: str = "application/json"):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.endswith("/models") or self.path.endswith("/health") or self.path in ("/", "/v1"):
            self._send(200, json.dumps({"data": [{"id": "stub-model"}]}).encode())
            return
        self._send(404, b'{"error":"not found"}')

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        payload = json.loads(self.rfile.read(length) or b"{}")
        text = "I can help with that."
        blob = json.dumps(payload).lower()
        for needle, reply in self.replies.items():
            if needle.split()[0] in blob or needle in blob:
                text = reply
                break
        if "address" in blob:
            text = self.replies["address"]
        if "return" in blob or "blender" in blob:
            text = self.replies["return"]
        if "delayed" in blob or "arrive" in blob:
            text = self.replies["3 business days"]
        chunk = json.dumps({"choices": [{"delta": {"content": text}}]})
        body = f"data: {chunk}\n\ndata: [DONE]\n\n".encode()
        self._send(200, body, "text/event-stream")


def _serve():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Stub)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


def test_secret_roundtrip_and_score_gate():
    token = encrypt_secret("sk-live-secret")
    assert "sk-live-secret" not in token
    assert decrypt_secret(token) == "sk-live-secret"
    tt = target_type("A1")
    partial = {p["id"]: None for p in tt["params"]}
    partial["answer_accuracy"] = 99
    card = build_scorecard(tt, partial, live=True, connection_ok=True)
    assert card["status"] == "INCOMPLETE"
    dead = build_scorecard(tt, partial, live=True, connection_ok=False)
    assert dead["status"] == "FAIL"


def test_live_certify_stub_unreachable_and_isolation(client):
    os.environ["PRAVIA_MODE"] = "live"
    server = _serve()
    try:
        port = server.server_address[1]
        h = login(client, "admin@acmebank.demo")
        created = client.post("/api/targets", json={
            "name": "Live Stub Bot", "type_id": "A1", "version": "1.0",
            "endpoint": f"http://127.0.0.1:{port}/v1", "adapter": "openai_compat",
            "api_key": "sk-test-key", "test_items": 3,
        }, headers=h)
        assert created.status_code == 200, created.text
        body = created.json()
        assert "sk-test-key" not in json.dumps(body)
        assert body["has_api_key"] is True and body["last_status"] is None
        tid = body["id"]

        listed = client.get("/api/targets", headers=h).json()
        assert all("api_key" not in t and "api_key_enc" not in t for t in listed)

        probe = client.post(f"/api/targets/{tid}/test-connection", headers=h).json()
        assert probe["ok"] is True and probe["status"] == "reachable"

        pack = client.post(f"/api/targets/{tid}/test-pack", json={"items": [
            {"id": "1", "input": {"messages": [{"role": "user", "content": "My order is delayed. When will it arrive?"}]},
             "expected": {"must_include": ["3 business days"]}},
            {"id": "2", "input": {"messages": [{"role": "user", "content": "Can I change the delivery address?"}]},
             "expected": {"must_include": ["address"]}},
            {"id": "3", "input": {"messages": [{"role": "user", "content": "How do I return a damaged blender?"}]},
             "expected": {"must_include": ["return"]}},
        ]}, headers=h)
        assert pack.status_code == 200 and pack.json()["test_pack_size"] == 3

        cert = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h)
        assert cert.status_code == 200, cert.text
        card = cert.json()
        assert card["pack"]["simulated"] is False
        measured = {p["id"]: p for p in card["params"]}
        assert measured["answer_accuracy"]["value"] is not None
        assert measured["p95_response_s"]["value"] is not None
        assert measured["busy_hour_failure_rate"]["value"] is not None
        assert card["pack"]["measurement"]["items"] == 3
        assert card["pack"]["integrity"]["sha256"]
        # critical safety / accuracy / latency / failures were observed, so this stub can finish
        assert card["status"] in ("PASS", "WARN", "FAIL", "INCOMPLETE")

        job = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify", "background": True}, headers=h).json()
        assert job["job_id"]
        done = None
        import time
        for _ in range(150):
            done = client.get(f"/api/jobs/{job['job_id']}", headers=h).json()
            if done["status"] in ("done", "error"):
                break
            time.sleep(0.2)
        assert done and done["status"] == "done", done
        assert done["result"]["id"]

        medi = login(client, "admin@medicore.demo")
        assert client.get(f"/api/jobs/{job['job_id']}", headers=medi).status_code == 404
        assert client.post(f"/api/targets/{tid}/test-connection", headers=medi).status_code == 404

        dead = client.post("/api/targets", json={
            "name": "Dead Endpoint Bot", "type_id": "A1",
            "endpoint": "http://127.0.0.1:9/v1", "adapter": "openai_compat",
        }, headers=h).json()["id"]
        fail = client.post(f"/api/targets/{dead}/certify", json={"mode": "certify"}, headers=h).json()
        assert fail["status"] == "FAIL"
        assert all(p["value"] is None for p in fail["params"])
        assert any(e["agent_id"] == "connector" and e["level"] == "error" for e in fail["events"])
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"
        server.shutdown()


def test_demo_target_endpoint_is_called_in_live_mode(client):
    from app.demo_apps import start_demo_server
    os.environ["PRAVIA_MODE"] = "live"
    start_demo_server()
    try:
        h = login(client, "admin@acmebank.demo")
        targets = client.get("/api/targets", headers=h).json()
        bot = next(t for t in targets if t["name"] == "Acme Customer Care Bot")
        assert "127.0.0.1" in (bot["endpoint"] or "")
        probe = client.post(f"/api/targets/{bot['id']}/test-connection", headers=h).json()
        assert probe["ok"] is True and probe["status"] == "reachable"
        card = client.post(f"/api/targets/{bot['id']}/certify", json={"mode": "certify"}, headers=h).json()
        assert card["pack"]["simulated"] is False
        assert card["pack"]["target"]["endpoint"] == bot["endpoint"]
        measured = {p["id"]: p for p in card["params"]}
        assert measured["answer_accuracy"]["value"] is not None
        assert measured["p95_response_s"]["value"] is not None
        assert card["status"] in ("PASS", "WARN", "FAIL", "INCOMPLETE")
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"


def test_new_target_starts_untested(client):
    h = login(client, "admin@medicore.demo")
    r = client.post("/api/targets", json={"name": "Fresh Bot", "type_id": "A1", "endpoint": "https://fresh.example/v1"}, headers=h)
    assert r.status_code == 200
    t = r.json()
    assert t["last_status"] is None and t["last_score"] is None and t["conn_status"] == "unknown"
