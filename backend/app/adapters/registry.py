"""Adapter registry: maps engine keys to adapter classes and default endpoints."""
from __future__ import annotations

from .base import TargetAdapter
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
}


def build_adapter(key: str, url: str | None = None, model: str | None = None, api_key: str | None = None) -> TargetAdapter:
    d = ENGINE_DEFAULTS.get(key, ENGINE_DEFAULTS["vllm"])
    return d["adapter"](url or d["url"], model or "default", api_key)
