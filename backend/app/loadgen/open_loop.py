"""Open-loop load generator for live mode (module M3: Load & Burst Lab).

'Open loop' means requests are fired on a fixed arrival schedule regardless of how fast the
server answers, so a slow server cannot slow down the test (a closed-loop tester would hide
queueing). The same request trace is replayed twice: evenly (steady) and clustered (burst).
"""
from __future__ import annotations

import asyncio
import random
import time
from dataclasses import dataclass

from ..adapters.base import Completion, TargetAdapter


@dataclass
class RequestRecord:
    t_send_s: float
    phase: str
    item_id: str
    attempt: int
    ttft_ms: float
    e2e_ms: float
    tokens_out: int
    http_status: int
    timed_out: bool
    text: str


def arrival_schedule(duration_s: int, base_rps: float, burst_rps: float | None = None,
                     bursts: list[tuple[int, int]] | None = None, seed: int = 7) -> list[float]:
    """Poisson arrivals; rate switches to burst_rps inside burst windows."""
    rnd, t, out = random.Random(seed), 0.0, []
    while t < duration_s:
        in_burst = bool(bursts) and any(a <= t < b for a, b in bursts)
        rate = (burst_rps if in_burst and burst_rps else base_rps) or 1e-9
        t += rnd.expovariate(rate)
        if t < duration_s:
            out.append(t)
    return out


async def replay(adapter: TargetAdapter, items: list[dict], schedule: list[float], phase: str,
                 timeout_s: float, max_retries: int = 2, max_tokens: int = 256) -> list[RequestRecord]:
    """Fire one request per scheduled arrival, cycling through the dataset items."""
    records: list[RequestRecord] = []
    t0 = time.perf_counter()

    async def one(i: int, at: float) -> None:
        await asyncio.sleep(max(0.0, at - (time.perf_counter() - t0)))
        item = items[i % len(items)]
        for attempt in range(max_retries + 1):
            try:
                c: Completion = await asyncio.wait_for(adapter.complete(item["input"]["messages"], max_tokens=max_tokens), timeout_s)
                to = c.http_status in (408, 504)
            except asyncio.TimeoutError:
                c, to = Completion("", 0, timeout_s * 1000, 0, 408, "timeout"), True
            records.append(RequestRecord(at, phase, item.get("id", str(i)), attempt + 1, c.ttft_ms, c.e2e_ms,
                                         c.tokens_out, c.http_status, to, c.text))
            if not to:
                break
            await asyncio.sleep(0.5 * (2 ** attempt))  # exponential backoff

    await asyncio.gather(*(one(i, at) for i, at in enumerate(schedule)))
    return records
