from app.engine.gates import gate_for, recommend
from app.engine.simulator import SimConfig, simulate, summary
from app.schemas import Gates


def test_simulation_is_deterministic():
    a = simulate("vllm", SimConfig(), 42)
    b = simulate("vllm", SimConfig(), 42)
    assert a["p95_burst"] == b["p95_burst"] and a["caor_burst"] == b["caor_burst"]


def test_burst_is_harder_than_steady():
    r = simulate("vllm", SimConfig(burst_rps=200), 1)
    assert r["p95_burst"] > r["p95_steady"]
    assert r["timeout_burst"] >= r["timeout_steady"]


def test_ollama_is_not_built_for_peak_load():
    r = simulate("ollama", SimConfig(), 1)
    g = gate_for(r, Gates(), 4.0, "t")
    assert g["decision"] == "FAIL" and g["reasons"]


def test_recommendation_picks_lowest_caor_passing_target():
    res = [simulate(k, SimConfig(), 3) for k in ("vllm", "sglang", "ollama")]
    dec = [gate_for(r, Gates(max_timeout_rate=0.2), 4.0, "t") for r in res]
    best, text = recommend(res, dec, "UC-01")
    assert text
    if best:
        passing = [r for r, d in zip(res, dec) if d["decision"] == "PASS"]
        assert best["caor_burst"] == min(r["caor_burst"] for r in passing)


def test_summary_shape():
    s = summary(simulate("sglang", SimConfig(), 9))
    for k in ("quality_pass_rate", "e2e_s_p95_burst", "timeout_rate_burst", "caor_usd_per_1k_burst", "agent"):
        assert k in s
