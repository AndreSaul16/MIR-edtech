"""Tests de las rutas HTTP de ai-gen-svc (SQLite en memoria)."""
import pytest


@pytest.mark.asyncio
async def test_health(client):
    r = await client.get("/api/v1/ai/health")
    assert r.status_code == 200
    assert r.json()["service"] == "ai-gen-svc"


@pytest.mark.asyncio
async def test_generate_case_persists_job_and_returns_case(client):
    r = await client.post(
        "/api/v1/ai/generate-case",
        json={"specialty": "cardiologia", "difficulty": 0.5, "count": 1},
    )
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "completed"
    assert body["cove_verified"] is True
    assert body["cod_passes"] == 3
    assert len(body["items"]) == 1
    case = body["items"][0]
    assert case["specialty"] == "CARD"
    assert case["status"] == "draft"
    assert case["ai_generated"] is True
    assert len(case["options"]) == 4


@pytest.mark.asyncio
async def test_generate_multiple_cases(client):
    r = await client.post(
        "/api/v1/ai/generate-case",
        json={"specialty": "nefrologia", "count": 3},
    )
    assert r.status_code == 201
    assert len(r.json()["items"]) == 3


@pytest.mark.asyncio
async def test_get_job_roundtrip(client):
    created = (await client.post(
        "/api/v1/ai/generate-case", json={"specialty": "neumologia"}
    )).json()
    job_id = created["job_id"]
    got = await client.get(f"/api/v1/ai/generation-jobs/{job_id}")
    assert got.status_code == 200
    assert got.json()["job_id"] == job_id
    assert got.json()["items"][0]["specialty"] == "NEUM"


@pytest.mark.asyncio
async def test_get_missing_job_404(client):
    r = await client.get("/api/v1/ai/generation-jobs/does-not-exist")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_count_over_max_rejected(client):
    r = await client.post(
        "/api/v1/ai/generate-case", json={"specialty": "cardiologia", "count": 9}
    )
    assert r.status_code == 422
