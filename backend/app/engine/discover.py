"""Find the application API when the registered URL is a web page."""
from __future__ import annotations

from urllib.parse import urlparse

import httpx

from ..adapters.http_json import verify_for


def _origin(url: str) -> str:
    parsed = urlparse(url)
    if not parsed.scheme or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}"


def _is_html(response: httpx.Response) -> bool:
    ctype = response.headers.get("content-type", "")
    text = (response.text or "").lstrip().lower()
    return "html" in ctype or text.startswith("<!doctype html") or text.startswith("<html")


def _is_json(response: httpx.Response) -> bool:
    ctype = response.headers.get("content-type", "")
    text = (response.text or "").lstrip()
    return "json" in ctype or text.startswith("{") or text.startswith("[")


async def _get(client: httpx.AsyncClient, url: str, headers: dict) -> httpx.Response | None:
    try:
        return await client.get(url, headers=headers)
    except Exception:  # noqa: BLE001
        return None


async def discover_application_api(url: str, api_key: str | None = None) -> dict:
    """Return a usable API endpoint when the given URL is a UI or health route."""
    raw = (url or "").strip()
    if not raw:
        return {"ok": False, "error": "Live mode needs an endpoint URL"}
    origin = _origin(raw)
    headers = {"Accept": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    timeout = httpx.Timeout(15.0, connect=5.0)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, verify=verify_for(raw)) as client:
        first = await _get(client, raw, headers)
        usable_json = (
            first is not None
            and _is_json(first)
            and not _is_html(first)
            and (first.status_code < 400 or first.status_code in (401, 403, 405))
        )
        if usable_json:
            chat = raw.rstrip("/")
            if chat.endswith("/api/health") or chat.endswith("/api/status"):
                chat = origin + "/api/chat"
            endpoint = chat if chat.endswith("/api/chat") else raw.rstrip("/")
            needs_auth = first.status_code in (401, 403)
            needs_plan = False
            if endpoint.endswith("/api/chat"):
                chat_state = await _chat_access(client, endpoint, headers)
                needs_auth = chat_state == "auth" or needs_auth
                needs_plan = chat_state == "plan"
            warning = _chat_warning(needs_auth, needs_plan, api_key)
            return {"ok": True, "endpoint": endpoint,
                    "adapter": "http_json" if "/api/" in endpoint else None, "discovered": endpoint != raw.rstrip("/"),
                    "health": raw, "needs_auth": needs_auth, "needs_plan": needs_plan, "warning": warning}

        health_urls = []
        if origin:
            health_urls.extend([f"{origin}/api/health", f"{origin}/api/status", f"{origin}/health"])
        html_seen = bool(first is not None and _is_html(first))
        health_ok = None
        db_ready = None
        for health_url in health_urls:
            response = await _get(client, health_url, headers)
            if response is None or response.status_code >= 500 or _is_html(response) or not _is_json(response):
                continue
            health_ok = health_url
            try:
                payload = response.json()
                if isinstance(payload, dict) and "db_ready" in payload:
                    db_ready = bool(payload.get("db_ready"))
            except Exception:  # noqa: BLE001
                payload = {}
            break
        if not health_ok:
            if html_seen:
                return {"ok": False, "error": "endpoint returned a web page, not an application API"}
            return {"ok": False, "error": "endpoint unreachable"}

        chat_url = f"{origin}/api/chat"
        needs_auth = False
        needs_plan = False
        try:
            probe = await client.post(chat_url, headers={**headers, "Content-Type": "application/json"},
                                      json={"message": "PRAVIA connection check", "agent_id": "CV1", "language": "en"})
            if probe.status_code in (401, 403):
                needs_auth = True
            elif probe.status_code == 402:
                needs_plan = True
            elif probe.status_code == 404:
                chat_url = health_ok
        except Exception:  # noqa: BLE001
            needs_auth = not bool(api_key)
        warning = _chat_warning(needs_auth, needs_plan, api_key)
        if not warning and db_ready is False:
            warning = "Application API found, but the application database is not ready."
        return {"ok": True, "endpoint": chat_url, "adapter": "http_json", "discovered": True,
                "health": health_ok, "needs_auth": needs_auth, "needs_plan": needs_plan,
                "db_ready": db_ready, "warning": warning}


def _chat_warning(needs_auth: bool, needs_plan: bool, api_key: str | None) -> str:
    if needs_plan:
        return "Chat is blocked by the application's care plan. This deployment has no evaluation route."
    if needs_auth and not api_key:
        return "Application API found. Chat requires an access token."
    return ""


async def _chat_access(client: httpx.AsyncClient, chat_url: str, headers: dict) -> str:
    try:
        probe = await client.post(chat_url, headers={**headers, "Content-Type": "application/json"},
                                  json={"message": "PRAVIA connection check", "agent_id": "CV1", "language": "en"})
    except Exception:  # noqa: BLE001
        return "auth" if "Authorization" not in headers else "ok"
    if probe.status_code in (401, 403):
        return "auth"
    if probe.status_code == 402:
        return "plan"
    return "ok"


async def _chat_needs_auth(client: httpx.AsyncClient, chat_url: str, headers: dict) -> bool:
    return await _chat_access(client, chat_url, headers) == "auth"
