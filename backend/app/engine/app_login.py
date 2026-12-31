"""Exchange an application login for a bearer token. The password is not stored."""
from __future__ import annotations

from urllib.parse import urlparse

import httpx


def _origin(url: str | None) -> str:
    parsed = urlparse(url or "")
    if not parsed.scheme or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}"


def token_can_read_admin_ragas(endpoint: str | None, token: str | None) -> bool:
    origin = _origin(endpoint)
    if not origin or not token:
        return False
    try:
        response = httpx.get(
            f"{origin}/api/admin/ragas",
            headers={"Accept": "application/json", "Authorization": f"Bearer {token}"},
            timeout=15,
            follow_redirects=True,
        )
    except Exception:  # noqa: BLE001
        return False
    return response.status_code == 200


def chat_access(endpoint: str | None, token: str | None) -> str:
    """Return ok, plan, auth, or unknown. A slow accepted chat is treated as ok."""
    origin = _origin(endpoint)
    if not origin or not token:
        return "auth"
    chat_url = endpoint if (endpoint or "").rstrip("/").endswith("/api/chat") else f"{origin}/api/chat"
    try:
        response = httpx.post(
            chat_url,
            headers={"Accept": "application/json", "Content-Type": "application/json", "Authorization": f"Bearer {token}"},
            json={"message": "PRAVIA connection check", "agent_id": "CV1", "language": "en"},
            timeout=12,
            follow_redirects=True,
        )
    except httpx.TimeoutException:
        return "ok"
    except Exception:  # noqa: BLE001
        return "unknown"
    if response.status_code in (401, 403):
        return "auth"
    if response.status_code == 402:
        return "plan"
    if response.status_code < 500:
        return "ok"
    return "unknown"


def exchange_application_login(endpoint: str | None, email: str, password: str) -> str:
    origin = _origin(endpoint)
    if not origin:
        raise ValueError("Application login needs an endpoint URL")
    last_error = "Application login failed"
    for path in ("/api/auth/token", "/api/auth/login"):
        try:
            response = httpx.post(
                f"{origin}{path}",
                json={"email": email.strip(), "password": password},
                timeout=20,
                follow_redirects=True,
            )
        except Exception as exc:  # noqa: BLE001
            last_error = str(exc)
            continue
        if response.status_code == 404:
            continue
        if response.status_code >= 400:
            detail = ""
            try:
                payload = response.json()
                detail = str(payload.get("detail") or payload.get("error") or "")
            except Exception:  # noqa: BLE001
                detail = response.text[:160]
            raise ValueError(detail or f"Application login failed with HTTP {response.status_code}")
        try:
            token = (response.json() or {}).get("token") or (response.json() or {}).get("access_token")
        except Exception as exc:  # noqa: BLE001
            raise ValueError("Application login did not return a token") from exc
        if not token:
            raise ValueError("Application login did not return a token")
        return str(token)
    raise ValueError(last_error)
