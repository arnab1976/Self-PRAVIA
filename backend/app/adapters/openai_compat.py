"""OpenAI-compatible adapter: covers vLLM, SGLang, TensorRT-LLM (trtllm-serve), LMDeploy,
Modular MAX, Ollama's /v1 endpoint and most hosted open-model APIs."""
from __future__ import annotations

import json

import httpx

from .base import Completion, TargetAdapter


class OpenAICompatAdapter(TargetAdapter):
    key = "openai_compat"

    def _headers(self) -> dict:
        h = {"Content-Type": "application/json"}
        if self.api_key:
            h["Authorization"] = f"Bearer {self.api_key}"
        return h

    async def health(self) -> dict:
        async with httpx.AsyncClient(timeout=10, follow_redirects=True) as c:
            last_error = "endpoint unreachable"
            for path in (f"{self.url}/models", self.url, f"{self.url}/health"):
                try:
                    r = await c.get(path, headers=self._headers())
                    if r.status_code >= 500:
                        last_error = f"http {r.status_code}"
                        continue
                    models = []
                    if r.status_code < 400 and "json" in r.headers.get("content-type", ""):
                        try:
                            models = [m.get("id") for m in r.json().get("data", []) if isinstance(m, dict)]
                        except Exception:  # noqa: BLE001
                            models = []
                    ctype = r.headers.get("content-type", "")
                    if "html" in ctype or (r.text or "").lstrip().lower().startswith("<!doctype html"):
                        last_error = "endpoint returned a web page, not an application API"
                        continue
                    if r.status_code < 500:
                        return {"ok": True, "engine": self.key, "version": r.headers.get("server"), "models": models}
                except Exception as exc:  # noqa: BLE001
                    last_error = str(exc)
            return {"ok": False, "engine": self.key, "error": last_error, "models": []}

    async def complete(self, messages, max_tokens=512, temperature=0.0, response_format=None, tools=None) -> Completion:
        body = {"model": self.model, "messages": messages, "max_tokens": max_tokens, "temperature": temperature, "stream": True}
        if response_format:
            body["response_format"] = response_format
        if tools:
            body["tools"] = tools
        start = self._now_ms()
        ttft, text, times = None, [], []
        try:
            async with httpx.AsyncClient(timeout=self.timeout_s) as c:
                async with c.stream("POST", f"{self.url}/chat/completions", headers=self._headers(), json=body) as r:
                    if r.status_code >= 400:
                        await r.aread()
                        return Completion("", 0, self._now_ms() - start, 0, r.status_code, f"http {r.status_code}")
                    async for line in r.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            break
                        chunk = json.loads(data)
                        delta = (chunk.get("choices") or [{}])[0].get("delta", {})
                        piece = delta.get("content") or ""
                        if delta.get("tool_calls"):
                            piece += json.dumps(delta["tool_calls"])
                        if piece:
                            now = self._now_ms()
                            ttft = ttft if ttft is not None else now - start
                            times.append(now - start)
                            text.append(piece)
            end = self._now_ms() - start
            return Completion("".join(text), ttft or end, end, len(times), 200, None, times)
        except httpx.TimeoutException:
            return Completion("", 0, self._now_ms() - start, 0, 408, "timeout")
        except Exception as exc:  # noqa: BLE001
            return Completion("", 0, self._now_ms() - start, 0, 599, str(exc))

    async def metrics(self) -> str | None:
        base = self.url[:-3] if self.url.endswith("/v1") else self.url
        async with httpx.AsyncClient(timeout=5) as c:
            try:
                r = await c.get(f"{base}/metrics")
                return r.text if r.status_code == 200 else None
            except Exception:  # noqa: BLE001
                return None
