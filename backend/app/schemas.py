"""Pydantic contracts (input and output schemas). These mirror the
'Input & Output Schemas' page of the portal."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

EMAIL = r"^[^@\s]+@[^@\s]+$"

# ---------------- auth ----------------
class LoginRequest(BaseModel):
    role: Literal["provider", "tenant"]
    email: str
    password: str
    tenant_id: str | None = None


class LoginResponse(BaseModel):
    token: str
    role: str
    name: str
    email: str
    tenant_id: str | None
    tenant_name: str | None = None
    tenant_role: str = ""


# ---------------- run spec (INPUT) ----------------
class Scorer(BaseModel):
    type: Literal["exact", "regex", "numeric", "semantic", "llm_judge", "json_schema", "rag_faithfulness"] = "llm_judge"
    threshold: float = 0.8


class QualitySpec(BaseModel):
    scorers: list[Scorer] = Field(default_factory=lambda: [Scorer(), Scorer(type="json_schema", threshold=1)])
    pass_threshold_Q: float = Field(0.80, ge=0, le=1)


class LatencySLO(BaseModel):
    ttft_ms_p95: int = 800
    e2e_ms_p95: int = 4000
    client_timeout_ms: int = 8000


class SteadyLoad(BaseModel):
    rate_rps: float = 20
    duration_s: int = 540


class BurstLoad(BaseModel):
    base_rps: float = 20
    burst_rps: float = 120
    burst_s: int = 30
    bursts: int = 3
    gap_s: int = 120


class RetryPolicy(BaseModel):
    max_retries: int = 2
    backoff: Literal["none", "linear", "exponential"] = "exponential"


class LoadSpec(BaseModel):
    steady: SteadyLoad = SteadyLoad()
    burst: BurstLoad = BurstLoad()
    client_retry: RetryPolicy = RetryPolicy()


class TargetRef(BaseModel):
    key: str = Field(description="Engine key: vllm, sglang, ollama, trtllm, lmdeploy, max, cloud")
    name: str | None = None
    adapter: Literal["openai_compat", "ollama", "cloud", "custom_http", "simulated"] = "openai_compat"
    url: str | None = None
    model: str | None = None
    cost_profile: str | None = None


class Gates(BaseModel):
    min_quality_pass_rate: float = 0.92
    max_timeout_rate: float = 0.01
    max_recovery_s: float = 60
    max_caor_usd_per_1k: float = 2.0


class RunSpec(BaseModel):
    use_case: str = Field("UC-01", pattern=r"^UC-0[1-8]$")
    suite: str | None = None
    dataset: str | None = None
    quality: QualitySpec = QualitySpec()
    latency_slo: LatencySLO = LatencySLO()
    load: LoadSpec = LoadSpec()
    targets: list[TargetRef]
    gates: Gates = Gates()
    gpu_profile: str = "l40s"
    replicas: int = Field(1, ge=1, le=16)
    seed: int | None = None


class TargetRegistration(BaseModel):
    name: str
    engine: str
    engine_version: str | None = None
    adapter: str = "openai_compat"
    url: str
    model: dict = Field(default_factory=dict)
    sampling: dict = Field(default_factory=lambda: {"temperature": 0, "top_p": 1, "max_tokens": 512})
    hardware: dict = Field(default_factory=dict)
    metrics_endpoint: str | None = None
    cost_profile: str | None = None


# ---------------- outputs ----------------
class AgentEvent(BaseModel):
    ts: datetime
    agent: str
    message: str
    level: Literal["info", "ok", "warn", "error"] = "info"


class GateCheck(BaseModel):
    metric: str
    value: float
    threshold: float
    op: Literal["<=", ">="]
    passed: bool = Field(alias="pass")

    model_config = {"populate_by_name": True}


class GateDecision(BaseModel):
    run_id: str
    target: str
    decision: Literal["PASS", "FAIL", "WARN"]
    checks: list[dict]
    reasons: list[str]


class RunSummary(BaseModel):
    id: str
    date: datetime
    use_case: str
    targets: list[str]
    created_by: str
    recommendation: str
    pass_count: int
    total: int
    best: str | None
    caor_per_1k: float | None
    quality: float


# ---------------- tenancy ----------------
class TenantCreate(BaseModel):
    name: str = Field(min_length=2)
    industry: str = "Banking (BFSI)"
    plan: Literal["Lab", "Pro", "Enterprise"] = "Lab"
    region: str = "India - Mumbai"
    isolation: str = "Shared (row-level security)"
    admin_email: str = Field(pattern=EMAIL)


class TenantPatch(BaseModel):
    plan: Literal["Lab", "Pro", "Enterprise"] | None = None
    status: Literal["Active", "Suspended"] | None = None


class InviteUser(BaseModel):
    name: str
    email: str = Field(pattern=EMAIL)
    tenant_role: str = "Business Viewer"
