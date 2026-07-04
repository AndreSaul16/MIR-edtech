"""Integration tests for path-svc endpoints (SQLite in-memory)."""
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

BASE = "/api/v1/paths"


def test_health():
    r = client.get(f"{BASE}/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def _create_cardio_path():
    payload = {
        "title": "Cardiología MIR",
        "specialty": "cardiology",
        "description": "Ruta base de cardio",
        "modules": [
            {"title": "Fundamentos", "concept_tags": ["cardio"],
             "prerequisites": [], "estimated_minutes": 120, "order_index": 0},
            {"title": "ECG", "concept_tags": ["ecg"],
             "prerequisites": [], "estimated_minutes": 120, "order_index": 1},
        ],
    }
    r = client.post(f"{BASE}/paths", json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def test_create_list_and_get_path():
    created = _create_cardio_path()
    path_id = created["id"]
    assert len(created["modules"]) == 2

    lst = client.get(f"{BASE}/paths", params={"specialty": "cardiology"})
    assert lst.status_code == 200
    assert any(p["id"] == path_id for p in lst.json())

    detail = client.get(f"{BASE}/paths/{path_id}")
    assert detail.status_code == 200
    assert detail.json()["title"] == "Cardiología MIR"
    assert len(detail.json()["modules"]) == 2


def test_get_unknown_path_404():
    assert client.get(f"{BASE}/paths/nope").status_code == 404


def test_enroll_and_my_paths_and_study_plan():
    created = _create_cardio_path()
    path_id = created["id"]

    enr = client.post(f"{BASE}/paths/{path_id}/enroll", params={"user_id": "u1"})
    assert enr.status_code == 201
    assert enr.json()["path_id"] == path_id

    # idempotent enroll
    enr2 = client.post(f"{BASE}/paths/{path_id}/enroll", params={"user_id": "u1"})
    assert enr2.status_code == 201
    assert enr2.json()["id"] == enr.json()["id"]

    mine = client.get(f"{BASE}/me/paths", params={"user_id": "u1"})
    assert mine.status_code == 200
    assert any(e["path_id"] == path_id for e in mine.json())

    plan = client.get(
        f"{BASE}/me/study-plan",
        params={"user_id": "u1", "minutes_per_week": 120, "weeks": 2},
    )
    assert plan.status_code == 200
    body = plan.json()
    assert body["user_id"] == "u1"
    assert len(body["weeks"]) == 2
    scheduled = [m for wk in body["weeks"] for m in wk["modules"]]
    # both 120-min modules scheduled, one per week under a 120 min/week budget
    assert len(scheduled) == 2


def test_study_plan_empty_without_enrollment():
    plan = client.get(f"{BASE}/me/study-plan", params={"user_id": "ghost"})
    assert plan.status_code == 200
    assert plan.json()["weeks"] == []
