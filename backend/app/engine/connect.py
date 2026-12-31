"""Connector: reach a registered target and record whether the endpoint is usable."""
from __future__ import annotations

from datetime import datetime, timezone
from urllib.parse import urlparse

from ..adapters.registry import build_adapter, default_adapter
from ..config import get_mode
from ..engine.discover import discover_application_api
from ..engine.evaluation import find_channel, target_tokens
from ..secrets import decrypt_secret


def endpoint_host(url: str | None) -> str:
    if not url:
        return ""
    try:
        parsed = urlparse(url)
        return parsed.netloc or url
    except Exception:  # noqa: BLE001
        return url


def is_demo_endpoint(url: str | None) -> bool:
    if not url:
        return True
    return any(m in url for m in (".example", ".internal.example", "https://x"))


def target_adapter(target):
    key = target.adapter or default_adapter(target.conn or "")
    return build_adapter(key, target.endpoint, target.model_name or "default", decrypt_secret(target.api_key_enc) or None)


async def check_connection(target, live: bool | None = None) -> dict:
    """Probe the target. Simulated mode skips the network; live mode always calls the endpoint."""
    live = get_mode() == "live" if live is None else live
    now = datetime.now(timezone.utc)
    if (target.conn or "") == "people":
        ok = bool(target.test_pack) or not live
        return {"ok": ok, "status": "reachable" if ok else "unreachable",
                "error": "" if ok else "Upload review outcomes before a live people test",
                "checked_at": now.isoformat(), "engine": "survey"}
    if not live:
        return {"ok": True, "status": "simulated", "error": "",
                "checked_at": now.isoformat(), "engine": target.adapter or "simulated"}
    if not target.endpoint:
        return {"ok": False, "status": "unreachable", "error": "Live mode needs an endpoint URL",
                "checked_at": now.isoformat(), "engine": target.adapter}
    channel = await find_channel(target.endpoint, target_tokens(target))
    if channel["state"] == "ok":
        target.endpoint = f'{channel["origin"]}/api/chat'
        target.adapter = "http_json"
        return {"ok": True, "status": "reachable", "error": "", "warning": "",
                "notice": f'{channel["application"]} evaluation access confirmed. Tests run without a care plan.',
                "evaluation": True, "channel": channel, "needs_auth": False, "needs_plan": False,
                "checked_at": now.isoformat(), "engine": "http_json",
                "endpoint": target.endpoint, "adapter": target.adapter, "models": []}
    discovered = await discover_application_api(target.endpoint, decrypt_secret(target.api_key_enc) or None)
    if discovered.get("ok") and discovered.get("endpoint"):
        target.endpoint = discovered["endpoint"]
        if discovered.get("adapter"):
            target.adapter = discovered["adapter"]
    elif discovered.get("error") == "endpoint returned a web page, not an application API":
        return {"ok": False, "status": "unreachable", "error": discovered["error"],
                "checked_at": now.isoformat(), "engine": target.adapter}
    health = await target_adapter(target).health()
    ok = bool(health.get("ok"))
    warning = discovered.get("warning") or ""
    needs_auth = bool(discovered.get("needs_auth"))
    needs_plan = bool(discovered.get("needs_plan"))
    if ok and needs_auth and not decrypt_secret(target.api_key_enc):
        warning = warning or "Application API found. Chat requires an access token."
    if ok and needs_plan:
        warning = warning or "Chat is blocked by the application's care plan. This deployment has no evaluation route."
    evaluation_auth = bool(ok and channel["state"] == "auth" and (needs_auth or needs_plan or not target.api_key_enc))
    if evaluation_auth:
        warning = "Application API found. Enter an admin login to test without a care plan."
        needs_auth = True
    return {"ok": ok, "status": "reachable" if ok else "unreachable",
            "error": "" if ok else str(health.get("error") or discovered.get("error") or "endpoint unreachable"),
            "warning": warning if ok else "",
            "needs_auth": needs_auth,
            "needs_plan": needs_plan,
            "evaluation": False,
            "evaluation_auth": evaluation_auth,
            "checked_at": now.isoformat(), "engine": health.get("engine") or target.adapter,
            "endpoint": target.endpoint, "adapter": target.adapter,
            "models": health.get("models") or []}


def apply_connection_result(target, result: dict) -> None:
    target.conn_status = result["status"]
    target.conn_error = result.get("error") or result.get("warning") or ""
    target.conn_checked_at = datetime.now(timezone.utc)
    if result.get("endpoint"):
        target.endpoint = result["endpoint"]
    if result.get("adapter"):
        target.adapter = result["adapter"]
