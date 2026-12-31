"""Engine Adapter SDK (module M1).

Every target under test - Ollama, vLLM, SGLang, TensorRT-LLM, LMDeploy, Modular MAX,
cloud APIs or a customer's own endpoint - is reached through a TargetAdapter. Adapters
normalise the request/response and capture per-token timing, so every engine is measured
the same way."""
from __future__ import annotations

import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass
class Completion:
    text: str
    ttft_ms: float
    e2e_ms: float
    tokens_out: int
    http_status: int = 200
    error: str | None = None
    token_times_ms: list[float] = field(default_factory=list)
    metrics: dict = field(default_factory=dict)


class TargetAdapter(ABC):
    """Contract every adapter implements."""

    key: str = "base"

    def __init__(self, url: str, model: str, api_key: str | None = None, timeout_s: float = 30.0):
        self.url, self.model, self.api_key, self.timeout_s = url.rstrip("/"), model, api_key, timeout_s

    @abstractmethod
    async def health(self) -> dict:
        """Return {'ok': bool, 'engine': str, 'version': str|None, 'models': [...]}."""

    @abstractmethod
    async def complete(self, messages: list[dict], max_tokens: int = 512, temperature: float = 0.0,
                       response_format: dict | None = None, tools: list[dict] | None = None) -> Completion:
        """Send one chat request, streaming, and record timing."""

    async def metrics(self) -> str | None:
        """Optional: Prometheus text exposition from the engine (vLLM / SGLang expose /metrics)."""
        return None

    @staticmethod
    def _now_ms() -> float:
        return time.perf_counter() * 1000
