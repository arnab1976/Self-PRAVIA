"""Encrypt target API keys at rest. Ciphertext is never returned by list/detail APIs."""
from __future__ import annotations

import base64
import hashlib
import hmac
import os

from .config import settings


def _key() -> bytes:
    return hashlib.sha256(f"pravia-target-secret:{settings.jwt_secret}".encode()).digest()


def encrypt_secret(plain: str | None) -> str:
    if not plain:
        return ""
    nonce = os.urandom(16)
    key = _key()
    data = plain.encode()
    stream = hashlib.shake_256(key + nonce).digest(len(data))
    cipher = bytes(a ^ b for a, b in zip(data, stream))
    mac = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(nonce + mac + cipher).decode()


def decrypt_secret(token: str | None) -> str:
    if not token:
        return ""
    raw = base64.urlsafe_b64decode(token.encode())
    nonce, mac, cipher = raw[:16], raw[16:48], raw[48:]
    key = _key()
    expected = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected):
        return ""
    stream = hashlib.shake_256(key + nonce).digest(len(cipher))
    return bytes(a ^ b for a, b in zip(cipher, stream)).decode()


def mask_secret(plain_or_flag: str | bool | None) -> str | None:
    if not plain_or_flag:
        return None
    if plain_or_flag is True:
        return "••••••••"
    text = str(plain_or_flag)
    if len(text) <= 4:
        return "••••"
    return "••••" + text[-4:]
