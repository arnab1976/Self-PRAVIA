"""Evaluation channel for applications that gate normal chat behind a subscription.

An application that exposes /api/evaluation/status and /api/evaluation/chat lets PRAVIA
test the real answer pipeline without a care plan. PRAVIA authenticates with the target's
admin token, its chat token, or a locally provisioned evaluation key that is only ever sent
to the origins listed beside it.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from urllib.parse import urlparse

import httpx

from ..adapters.http_json import verify_for
from ..secrets import decrypt_secret

PROTOCOL = "prism-evaluation-v1"
CONFIG_FILE = Path(__file__).resolve().parents[2] / ".evaluation.json"
# Remembers which origins offered the channel, so profile lookups need no network call.
_KNOWN: set[str] = set()


def origin_of(url: str | None) -> str:
    parsed = urlparse(url or "")
    return f"{parsed.scheme}://{parsed.netloc}".lower() if parsed.scheme and parsed.netloc else ""


def _origin_aliases(origin: str) -> set[str]:
    if not origin:
        return set()
    parsed = urlparse(origin)
    aliases = {origin}
    if parsed.hostname == "localhost":
        port = f":{parsed.port}" if parsed.port else ""
        aliases.add(f"{parsed.scheme}://127.0.0.1{port}".lower())
    elif parsed.hostname == "127.0.0.1":
        port = f":{parsed.port}" if parsed.port else ""
        aliases.add(f"{parsed.scheme}://localhost{port}".lower())
    return aliases


def _loopback_candidates(origin: str) -> list[str]:
    """Prefer 127.0.0.1 over localhost to avoid Windows IPv6 (::1) connection stalls."""
    parsed = urlparse(origin)
    if parsed.hostname == "localhost":
        port = f":{parsed.port}" if parsed.port else ""
        ipv4 = f"{parsed.scheme}://127.0.0.1{port}".lower()
        return [ipv4, origin]
    return [origin]


def _config() -> tuple[str, set[str]]:
    key = os.getenv("PRAVIA_EVAL_KEY", "").strip()
    origins = {origin_of(o.strip()) for o in os.getenv("PRAVIA_EVAL_ORIGINS", "").split(",") if o.strip()}
    if key:
        return key, origins - {""}
    if os.getenv("PRAVIA_EVAL_CONFIG", "on").lower() == "off":
        return "", set()
    try:
        data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return "", set()
    return str(data.get("key") or ""), {origin_of(o) for o in data.get("origins") or []} - {""}


def _credentials(endpoint: str | None, tokens: list[str | None]) -> list[dict]:
    creds: list[dict] = []
    key, origins = _config()
    if key and (_origin_aliases(origin_of(endpoint)) & origins):
        creds.append({"X-Prism-Eval-Key": key})
    for token in tokens:
        header = {"Authorization": f"Bearer {token}"}
        if token and header not in creds:
            creds.append(header)
    return creds


def target_tokens(target) -> list[str | None]:
    return [decrypt_secret(getattr(target, "admin_key_enc", "") or ""), decrypt_secret(target.api_key_enc or "")]


def known_channel(endpoint: str | None) -> bool:
    origin = origin_of(endpoint)
    if not origin:
        return False
    aliases = _origin_aliases(origin)
    key, origins = _config()
    return bool(aliases & _KNOWN) or bool(key and (aliases & origins))


def _accepted(response: httpx.Response) -> dict | None:
    if response.status_code != 200 or "json" not in response.headers.get("content-type", ""):
        return None
    try:
        data = response.json()
    except ValueError:
        return None
    return data if isinstance(data, dict) and data.get("protocol") == PROTOCOL else None


def _refused(response: httpx.Response) -> bool:
    return response.status_code in (401, 403) and "json" in response.headers.get("content-type", "") \
        and ("evaluation" in response.text.lower() or "invalid token" in response.text.lower())


def _channel(origin: str, headers: dict, data: dict, connect_origin: str | None = None) -> dict:
    _KNOWN.add(origin)
    fast = connect_origin or origin
    _KNOWN.add(fast)
    return {"state": "ok", "origin": origin, "connect_origin": fast, "url": f"{fast}/api/evaluation/chat",
            "headers": headers, "agents": list(data.get("agents") or []),
            "languages": list(data.get("languages") or []), "domain": data.get("domain") or "",
            "application": data.get("application") or "application"}


async def find_channel(endpoint: str | None, tokens: list[str | None]) -> dict:
    """Return {'state': 'ok'|'auth'|'absent', ...}. Never raises."""
    origin = origin_of(endpoint)
    if not origin:
        return {"state": "absent"}
    creds = _credentials(endpoint, tokens) or [{}]
    state = "absent"
    candidates = _loopback_candidates(origin)
    async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=5.0), follow_redirects=False, verify=verify_for(origin)) as client:
        for base in candidates:
            reachable = False
            for headers in creds:
                try:
                    response = await client.get(f"{base}/api/evaluation/status", headers={"Accept": "application/json", **headers})
                    reachable = True
                except Exception:  # noqa: BLE001
                    break
                data = _accepted(response)
                if data:
                    return _channel(origin, headers, data, connect_origin=base)
                if not _refused(response):
                    break
                state = "auth"
                _KNOWN.add(origin)
            if reachable:
                break
    return {"state": state}


def profile_description(description: str | None, endpoint: str | None) -> str:
    """Let the endpoint, as well as the name, mark an application as clinical."""
    text = description or ""
    return f"{text} clinical" if known_channel(endpoint) else text


def channel_available(endpoint: str | None, tokens: list[str | None], use_key: bool = True) -> bool:
    """Blocking variant for the synchronous login exchange."""
    origin = origin_of(endpoint)
    if not origin:
        return False
    creds = [h for h in _credentials(endpoint, tokens) if use_key or "X-Prism-Eval-Key" not in h]
    if not creds:
        return False
    for base in _loopback_candidates(origin):
        reachable = False
        for headers in creds:
            try:
                response = httpx.get(f"{base}/api/evaluation/status", headers={"Accept": "application/json", **headers},
                                     timeout=httpx.Timeout(20.0, connect=5.0), follow_redirects=False, verify=verify_for(base))
                reachable = True
            except Exception:  # noqa: BLE001
                break
            data = _accepted(response)
            if data:
                _channel(origin, headers, data, connect_origin=base)
                return True
            if not _refused(response):
                return False
        if reachable:
            return False
    return False
