"""Evidence integrity: every scorecard is sealed with a SHA-256 hash (sign it with Sigstore/cosign in production)."""
from __future__ import annotations

import hashlib
import json


def seal(pack: dict) -> dict:
    """Attach SHA-256 integrity hash. In production, sign the hash with Sigstore/cosign."""
    body = json.dumps(pack, sort_keys=True, default=str).encode()
    digest = hashlib.sha256(body).hexdigest()
    pack["integrity"] = {"sha256": digest, "signature": f"cosign:unsigned-dev:{digest[:16]}"}
    return pack
