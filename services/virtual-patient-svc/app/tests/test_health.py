from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_returns_200():
    response = client.get("/api/v1/virtual-patient/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
