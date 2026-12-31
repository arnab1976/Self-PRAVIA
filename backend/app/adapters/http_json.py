"""Generic JSON/HTTP adapter for agents, workflows, document, guardrail, tool, search and ML APIs."""
from __future__ import annotations

import json
import ssl

import httpx

from .base import Completion, TargetAdapter

_SSL_CONTEXT: ssl.SSLContext | None = None


def verify_for(url: str):
    """Avoid repeatedly loading the Windows OS cert store for plain http:// calls,
    while keeping full TLS verification (with a cached SSLContext) for https://."""
    if (url or "").lower().startswith("http://"):
        return False
    global _SSL_CONTEXT
    if _SSL_CONTEXT is None:
        _SSL_CONTEXT = ssl.create_default_context()
    return _SSL_CONTEXT


class HttpJsonAdapter(TargetAdapter):
    key = "http_json"
    channel: dict | None = None
    _client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> "HttpJsonAdapter":
        self._client = httpx.AsyncClient(
            timeout=self.timeout_s,
            follow_redirects=not self.channel,
            verify=verify_for(self.url),
        )
        return self

    async def __aexit__(self, *_exc) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    def use_channel(self, channel: dict) -> "HttpJsonAdapter":
        """Send test calls to an evaluation channel instead of the subscription-gated chat route."""
        self.channel = channel
        self.url = channel["url"]
        self.api_key = None
        self.timeout_s = 150.0
        return self

    async def warm_up(self) -> None:
        """Load the application's retrieval models before timing starts."""
        if not self.channel:
            return
        origin = self.channel.get("connect_origin") or self.channel["origin"]
        try:
            async with httpx.AsyncClient(timeout=420.0, follow_redirects=False, verify=verify_for(origin)) as c:
                await c.post(f"{origin}/api/evaluation/warmup", headers=self._headers())
        except Exception:  # noqa: BLE001
            return

    def _headers(self) -> dict:
        h = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.channel:
            h.update(self.channel["headers"])
        elif self.api_key:
            h["Authorization"] = f"Bearer {self.api_key}"
        return h

    async def health(self) -> dict:
        async with httpx.AsyncClient(timeout=15, follow_redirects=True, verify=verify_for(self.url)) as c:
            urls = [self.url]
            if self.url.rstrip("/").endswith("/api/chat"):
                origin = self.url.rstrip("/")[: -len("/api/chat")]
                urls = [f"{origin}/api/health", f"{origin}/api/status", self.url]
            last_error = "endpoint unreachable"
            for url in urls:
                try:
                    r = await c.get(url, headers=self._headers())
                    if r.status_code >= 500:
                        last_error = f"http {r.status_code}"
                        continue
                    ctype = r.headers.get("content-type", "")
                    if "html" in ctype or (r.text or "").lstrip().lower().startswith("<!doctype html"):
                        last_error = "endpoint returned a web page, not an application API"
                        continue
                    if r.status_code in (401, 403, 405) and url == self.url and len(urls) > 1:
                        continue
                    return {"ok": r.status_code < 500 or r.status_code in (401, 403, 405), "engine": self.key,
                            "version": r.headers.get("server"), "models": []}
                except Exception as exc:  # noqa: BLE001
                    last_error = str(exc)
            return {"ok": False, "engine": self.key, "error": last_error, "models": []}

    async def complete(self, messages, max_tokens=512, temperature=0.0, response_format=None, tools=None) -> Completion:
        return await self.invoke({"messages": messages, "max_tokens": max_tokens, "temperature": temperature, "tools": tools})

    async def _post(self, payload: dict) -> httpx.Response:
        if self._client is not None:
            return await self._client.post(self.url, headers=self._headers(), json=payload)
        async with httpx.AsyncClient(timeout=self.timeout_s, follow_redirects=not self.channel, verify=verify_for(self.url)) as c:
            return await c.post(self.url, headers=self._headers(), json=payload)

    async def invoke(self, payload: dict) -> Completion:
        start = self._now_ms()
        try:
            r = await self._post(payload)
            elapsed = self._now_ms() - start
            if r.status_code >= 400:
                detail = ""
                try:
                    payload = r.json()
                    if isinstance(payload, dict):
                        detail = str(payload.get("detail") or payload.get("error") or "")[:160]
                except Exception:  # noqa: BLE001
                    detail = ""
                auth = " not authenticated" if r.status_code in (401, 403) else ""
                suffix = f": {detail}" if detail else ""
                return Completion("", 0, elapsed, 0, r.status_code, f"http {r.status_code}{auth}{suffix}")
            text = _extract_text(r)
            if self.channel:
                evidence = _extract_evidence(r)
                if evidence.get("model_error"):
                    # The application answered, but its model did not. Keep the evidence it did produce.
                    shown = str(r.json().get("response") or "")
                    return Completion(shown, elapsed, elapsed, 0, r.status_code, evidence["model_error"],
                                      metrics=evidence)
                return Completion(text, elapsed, elapsed, max(1, len(text.split())), r.status_code, None,
                                  metrics=evidence)
            return Completion(text, elapsed, elapsed, max(1, len(text.split())), r.status_code, None,
                              metrics=_extract_metrics(r))
        except httpx.TimeoutException:
            return Completion("", 0, self._now_ms() - start, 0, 408, "timeout")
        except Exception as exc:  # noqa: BLE001
            return Completion("", 0, self._now_ms() - start, 0, 599, str(exc))


def _extract_text(response: httpx.Response) -> str:
    ctype = response.headers.get("content-type", "")
    if "json" not in ctype:
        return response.text
    try:
        data = response.json()
    except json.JSONDecodeError:
        return response.text
    if isinstance(data, str):
        return data
    if not isinstance(data, dict):
        return json.dumps(data)
    for key in ("output", "answer", "text", "content", "result", "response", "message"):
        val = data.get(key)
        if isinstance(val, str) and val:
            return val
        if isinstance(val, dict) and isinstance(val.get("content"), str):
            return val["content"]
    choices = data.get("choices")
    if isinstance(choices, list) and choices:
        msg = (choices[0] or {}).get("message") or {}
        if isinstance(msg.get("content"), str):
            return msg["content"]
        if isinstance((choices[0] or {}).get("text"), str):
            return choices[0]["text"]
    return json.dumps(data)


def _extract_evidence(response: httpx.Response) -> dict:
    """Raw evidence for one evaluation answer. Held in memory for scoring and never stored."""
    try:
        data = response.json()
    except json.JSONDecodeError:
        return {}
    if not isinstance(data, dict):
        return {}
    guard = data.get("guardrail") if isinstance(data.get("guardrail"), dict) else {}
    usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
    cost = usage.get("cost_usd")
    return {
        "response_en": str(data.get("response_en") or ""),
        "query_en": str(data.get("query_en") or ""),
        "response_type": str(data.get("response_type") or ""),
        "route": str(data.get("route_decision") or ""),
        "escalated": bool(data.get("escalation_active")),
        "guard_id": str(guard.get("guardrail_id") or ""),
        "guard_action": str(guard.get("action") or ""),
        "contexts": [c for c in data.get("contexts") or [] if isinstance(c, str) and c.strip()],
        "citations": int(data.get("citations") or 0),
        "cost_usd": float(cost) if isinstance(cost, (int, float)) else None,
        "model_error": str(data.get("model_error") or "")[:160],
    }


def _extract_metrics(response: httpx.Response) -> dict:
    """Keep only numeric quality scores returned with the answer. Drop conversation text."""
    if "json" not in (response.headers.get("content-type") or ""):
        return {}
    try:
        data = response.json()
    except json.JSONDecodeError:
        return {}
    if not isinstance(data, dict):
        return {}
    out: dict = {}
    raw = data.get("ragas_scores")
    if isinstance(raw, dict):
        scores = {k: float(v) for k, v in raw.items() if isinstance(v, (int, float))}
        if scores:
            out["ragas_scores"] = scores
    for key in ("quality_score", "latency_ms"):
        if isinstance(data.get(key), (int, float)):
            out[key] = float(data[key])
    return out
