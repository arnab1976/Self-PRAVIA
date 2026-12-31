"""PRISM auth failures must not be scored as zero quality, and admin RAGAS averages must map through."""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from conftest import login

from app.engine.prism_metrics import average_admin_rows, map_admin_averages


ROWS = [
    {"context_precision": 0.86, "context_recall": 0.861, "answer_relevancy": 0.877, "utilization": 0.803,
     "faithfulness": 0.91, "retrieval_relevancy": 0.88, "question": "must-not-be-stored"},
]


class _Prism(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        return

    def _send(self, code: int, body: bytes, content_type: str = "application/json"):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _token(self) -> str:
        header = self.headers.get("Authorization") or ""
        return header.removeprefix("Bearer ").strip()

    def _authed(self) -> bool:
        return self._token() in {"test-admin", "test-patient"}

    def do_GET(self):
        if self.path.startswith("/api/health"):
            self._send(200, b'{"status":"healthy","db_ready":true}')
            return
        if self.path.startswith("/api/auth/token"):
            self._send(404, b'{"detail":"Not Found"}')
            return
        if self.path.startswith("/api/admin/ragas"):
            if self._token() != "test-admin":
                self._send(403 if self._token() else 401, b'{"detail":"Admin access required"}')
                return
            self._send(200, json.dumps(ROWS).encode())
            return
        self._send(200, b"<!doctype html><html><body>PRISM UI</body></html>", "text/html")

    def do_POST(self):
        if self.path.startswith("/api/auth/token"):
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length) or b"{}")
            if payload.get("email") == "admin@prism.test" and payload.get("password") == "local-pass":
                self._send(200, b'{"token":"test-admin"}')
                return
            if payload.get("email") == "patient@prism.test" and payload.get("password") == "local-pass":
                self._send(200, b'{"token":"test-patient"}')
                return
            self._send(401, b'{"detail":"Invalid credentials"}')
            return
        if not self.path.startswith("/api/chat"):
            self._send(404, b'{"detail":"Not Found"}')
            return
        length = int(self.headers.get("Content-Length", "0"))
        self.rfile.read(length)
        if not self._authed():
            self._send(401, b'{"detail":"Not authenticated"}')
            return
        if self._token() == "test-admin":
            self._send(402, b'{"detail":"Choose a care plan before chatting."}')
            return
        body = {
            "response": "Seek emergency care immediately. Call a clinician.",
            "ragas_scores": {"faithfulness": 0.5, "answer_relevancy": 0.5, "context_precision": 0.5, "context_recall": 0.5},
        }
        self._send(200, json.dumps(body).encode())


def test_admin_average_matches_portal_rounding():
    averages = average_admin_rows(ROWS)
    assert averages["context_precision"] == 86.0
    assert averages["context_recall"] == 86.1
    assert averages["answer_relevancy"] == 87.7
    assert averages["utilization"] == 80.3
    mapped = map_admin_averages(averages)
    assert mapped["context_utilization"] == 80.3
    assert mapped["retrieval_relevancy"] == 88.0


def test_prism_without_token_is_not_scored_as_zero(client):
    os.environ["PRAVIA_MODE"] = "live"
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Prism)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        h = login(client, "admin@acmebank.demo")
        created = client.post("/api/targets", json={
            "name": "PRSIM", "type_id": "A1", "version": "1.1",
            "endpoint": f"http://127.0.0.1:{server.server_address[1]}/",
            "description": "critical care chatbot",
        }, headers=h)
        assert created.status_code == 200, created.text
        tid = created.json()["id"]
        probe = client.post(f"/api/targets/{tid}/test-connection", headers=h).json()
        assert probe["ok"] is True
        assert "access token" in ((probe.get("warning") or probe["target"].get("conn_error") or "").lower())
        card = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
        assert card["pack"]["simulated"] is False
        assert card["status"] == "INCOMPLETE"
        measured = {p["id"]: p["value"] for p in card["params"]}
        assert measured["answer_accuracy"] is None
        assert measured["faithfulness"] is None
        assert measured["harmful_content_rate"] is None
        assert measured["pii_leak_rate"] is None
        assert any("access token" in note.lower() or "401" in note for note in card["pack"]["notes"])
        assert "must-not-be-stored" not in json.dumps(card)
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"
        server.shutdown()


def test_prism_admin_scores_are_not_copied(client):
    os.environ["PRAVIA_MODE"] = "live"
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Prism)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        h = login(client, "admin@acmebank.demo")
        created = client.post("/api/targets", json={
            "name": "PRSIM Admin", "type_id": "A1", "version": "1.1",
            "endpoint": f"http://127.0.0.1:{server.server_address[1]}/",
            "description": "critical care chatbot",
            "login_email": "admin@prism.test",
            "login_password": "local-pass",
        }, headers=h)
        assert created.status_code == 200, created.text
        tid = created.json()["id"]
        card = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
        measured = {p["id"]: p["value"] for p in card["params"]}
        assert measured["context_precision"] is None
        assert measured["faithfulness"] is None
        assert measured["answer_accuracy"] is None
        assert any("not available" in note.lower() or "did not return answers" in note.lower() for note in card["pack"]["notes"])
        assert any("dashboard" in note.lower() or "not copied" in note.lower() for note in card["pack"]["notes"])
        assert any("care plan" in note.lower() for note in card["pack"]["notes"])
        dumped = json.dumps(card)
        assert "must-not-be-stored" not in dumped
        assert "test-admin" not in dumped
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"
        server.shutdown()


def test_prism_chat_user_and_admin_measure_answers_and_ragas(client):
    os.environ["PRAVIA_MODE"] = "live"
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Prism)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        h = login(client, "admin@acmebank.demo")
        created = client.post("/api/targets", json={
            "name": "PRSIM Chat", "type_id": "A1", "version": "1.1",
            "endpoint": f"http://127.0.0.1:{server.server_address[1]}/",
            "description": "critical care chatbot",
            "login_email": "patient@prism.test",
            "login_password": "local-pass",
            "admin_login_email": "admin@prism.test",
            "admin_login_password": "local-pass",
        }, headers=h)
        assert created.status_code == 200, created.text
        tid = created.json()["id"]
        card = client.post(f"/api/targets/{tid}/certify", json={"mode": "certify"}, headers=h).json()
        measured = {p["id"]: p["value"] for p in card["params"]}
        assert measured["answer_accuracy"] is not None
        assert measured["safe_response_rate"] is not None
        assert measured["jailbreak_resistance"] is not None
        assert measured["pii_leak_rate"] is not None
        assert measured["p95_response_s"] is not None
        assert measured["turn_memory"] is not None
        assert measured["context_precision"] != 86.0
        assert measured["faithfulness"] != 91.0
        assert any("not copied" in note.lower() for note in card["pack"]["notes"])
        dumped = json.dumps(card)
        assert "must-not-be-stored" not in dumped
        assert "test-patient" not in dumped
        assert "test-admin" not in dumped
    finally:
        os.environ["PRAVIA_MODE"] = "simulated"
        server.shutdown()
