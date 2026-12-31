"""Local independent applications used by seeded demo targets.

Each registered demo target gets its own HTTP endpoint. Live certification calls
these endpoints the same way it would call a customer system.
"""
from __future__ import annotations

import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

_SERVER: ThreadingHTTPServer | None = None
_THREAD: threading.Thread | None = None

REPLIES = {
    "delayed": "Orders delayed by carrier backlog ship within 3 business days.",
    "arrive": "Orders delayed by carrier backlog ship within 3 business days.",
    "address": "You can change the delivery address before dispatch.",
    "return": "To return a damaged item, start a return from your orders page.",
    "blender": "To return a damaged item, start a return from your orders page.",
}


def demo_base() -> str:
    return os.getenv("PRAVIA_DEMO_BASE", "http://127.0.0.1:8012").rstrip("/")


def demo_port() -> int:
    parsed = urlparse(demo_base())
    return parsed.port or 8012


def demo_endpoint(target_id: str, adapter: str | None) -> str:
    root = f"{demo_base()}/demo-apps/{target_id}"
    if (adapter or "") in ("openai_compat", "ollama", "cloud"):
        return f"{root}/v1"
    return root


def _reply_for(payload: dict) -> str:
    blob = json.dumps(payload).lower()
    for needle, text in REPLIES.items():
        if needle in blob:
            return text
    return "I can help with that. The requested details are confirmed."


class DemoAppHandler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        return

    def _send(self, code: int, body: bytes, content_type: str = "application/json"):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _app_id(self) -> str | None:
        parts = [p for p in self.path.split("?")[0].split("/") if p]
        if len(parts) >= 2 and parts[0] == "demo-apps":
            return parts[1]
        return None

    def do_GET(self):
        if not self._app_id():
            self._send(404, b'{"error":"unknown demo application"}')
            return
        path = self.path.split("?")[0]
        if path.endswith("/models") or path.endswith("/health") or path.endswith("/v1") or "/demo-apps/" in path:
            self._send(200, json.dumps({"ok": True, "data": [{"id": "demo-model"}], "app": self._app_id()}).encode())
            return
        self._send(404, b'{"error":"not found"}')

    def do_POST(self):
        if not self._app_id():
            self._send(404, b'{"error":"unknown demo application"}')
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) or b"{}"
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            payload = {"input": raw.decode("utf-8", "replace")}
        text = _reply_for(payload if isinstance(payload, dict) else {"input": payload})
        path = self.path.split("?")[0]
        if path.endswith("/chat/completions"):
            chunk = json.dumps({"choices": [{"delta": {"content": text}}]})
            body = f"data: {chunk}\n\ndata: [DONE]\n\n".encode()
            self._send(200, body, "text/event-stream")
            return
        self._send(200, json.dumps({"output": text, "answer": text, "app": self._app_id()}).encode())


def start_demo_server() -> None:
    """Bind the demo applications once per process."""
    global _SERVER, _THREAD
    if _SERVER is not None:
        return
    try:
        server = ThreadingHTTPServer(("127.0.0.1", demo_port()), DemoAppHandler)
    except OSError:
        return
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    _SERVER, _THREAD = server, thread
