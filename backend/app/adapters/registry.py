"""Adapter registry: maps engine keys to adapter classes and default endpoints."""
from __future__ import annotations

from .base import TargetAdapter
from .http_json import HttpJsonAdapter
from .openai_compat import OpenAICompatAdapter


class OllamaAdapter(OpenAICompatAdapter):
    """Ollama exposes an OpenAI-compatible API under /v1; health uses /api/tags."""
    key = "ollama"


class CloudAdapter(OpenAICompatAdapter):
    """Cloud model APIs. For 100+ providers, route through a LiteLLM proxy (OpenAI-compatible)."""
    key = "cloud"


ENGINE_DEFAULTS = {
    "vllm":     {"adapter": OpenAICompatAdapter, "url": "http://localhost:8000/v1"},
    "sglang":   {"adapter": OpenAICompatAdapter, "url": "http://localhost:30000/v1"},
    "ollama":   {"adapter": OllamaAdapter,       "url": "http://localhost:11434/v1"},
    "trtllm":   {"adapter": OpenAICompatAdapter, "url": "http://localhost:8001/v1"},
    "lmdeploy": {"adapter": OpenAICompatAdapter, "url": "http://localhost:23333/v1"},
    "max":      {"adapter": OpenAICompatAdapter, "url": "http://localhost:8002/v1"},
    "cloud":    {"adapter": CloudAdapter,        "url": "http://localhost:4000/v1"},  # LiteLLM proxy
    "openai_compat": {"adapter": OpenAICompatAdapter, "url": "http://localhost:8000/v1"},
    "http_json": {"adapter": HttpJsonAdapter, "url": "http://localhost:8088"},
}

CONN_ADAPTER = {
    "chat_api": "openai_compat",
    "model": "openai_compat",
    "engine": "openai_compat",
    "cloud": "cloud",
    "gateway": "openai_compat",
    "agent_api": "http_json",
    "workflow_api": "http_json",
    "doc_api": "http_json",
    "vision_api": "http_json",
    "voice_api": "http_json",
    "search_api": "http_json",
    "guardrail": "http_json",
    "tool_api": "http_json",
    "ml_api": "http_json",
    "people": "survey",
}


def default_adapter(conn: str) -> str:
    return CONN_ADAPTER.get(conn, "http_json")


def normalise_url(url: str) -> str:
    u = (url or "").rstrip("/")
    for suffix in ("/chat/completions", "/completions"):
        if u.endswith(suffix):
            u = u[: -len(suffix)]
    return u


def build_adapter(key: str, url: str | None = None, model: str | None = None, api_key: str | None = None) -> TargetAdapter:
    d = ENGINE_DEFAULTS.get(key, ENGINE_DEFAULTS["openai_compat" if key != "http_json" else "http_json"])
    adapter_cls = d["adapter"] if key in ENGINE_DEFAULTS else (HttpJsonAdapter if key == "http_json" else OpenAICompatAdapter)
    resolved = normalise_url(url or d["url"])
    timeout_s = 90.0 if resolved.endswith("/api/chat") else 30.0
    return adapter_cls(resolved, model or "default", api_key, timeout_s=timeout_s)
