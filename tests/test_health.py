from unittest.mock import AsyncMock, MagicMock

import pytest

import server as app_module

pytestmark = pytest.mark.asyncio


async def test_db_health_ok(client):
    r = await client.get("/health/db")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "database": "ok"}


async def test_db_health_reports_503_without_leaking_details(client, monkeypatch):
    broken = MagicMock()
    broken.users.find_one = AsyncMock(side_effect=RuntimeError("secret-host.mongodb.net"))
    monkeypatch.setattr(app_module, "db", broken)

    r = await client.get("/health/db")
    assert r.status_code == 503
    assert "secret-host" not in r.text
    # Plain liveness must not depend on the database.
    assert (await client.get("/health")).status_code == 200
