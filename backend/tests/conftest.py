import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["DATABASE_URL"] = "sqlite:///./test_pravia.db"
os.environ["SEED_DEMO_DATA"] = "true"
os.environ["PRAVIA_MODE"] = "simulated"
os.environ["PRAVIA_EVAL_CONFIG"] = "off"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="session")
def client():
    from app.main import app
    from app.seed import reset_and_seed
    reset_and_seed()
    with TestClient(app) as c:
        yield c
    from app.db import engine
    engine.dispose()
    Path("test_pravia.db").unlink(missing_ok=True)


def login(client, email, role="tenant", password="demo"):
    r = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
