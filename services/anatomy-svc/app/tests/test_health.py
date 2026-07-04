import pytest


@pytest.mark.asyncio
async def test_health(client):
    r = await client.get("/api/v1/anatomy/health")
    assert r.status_code == 200
    body = r.json()
    assert body == {"status": "healthy", "service": "anatomy-svc"}
