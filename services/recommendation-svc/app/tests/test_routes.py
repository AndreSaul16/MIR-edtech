"""Integration tests for recommendation-svc endpoints (SQLite in-memory)."""
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

BASE = "/api/v1/recommendations"


def test_health():
    r = client.get(f"{BASE}/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_signal_ingest_and_recommend_flow():
    # u1 answers two cardio items (one wrong -> gap), u2 shares history + item3.
    signals = [
        {"user_id": "u1", "item_id": "i1", "specialty": "cardio",
         "concept_tags": ["cardio", "ecg"], "correct": True},
        {"user_id": "u1", "item_id": "i2", "specialty": "cardio",
         "concept_tags": ["cardio", "arrhythmia"], "correct": False},
        {"user_id": "u2", "item_id": "i1", "specialty": "cardio",
         "concept_tags": ["cardio", "ecg"], "correct": True},
        {"user_id": "u2", "item_id": "i2", "specialty": "cardio",
         "concept_tags": ["cardio", "arrhythmia"], "correct": True},
        {"user_id": "u2", "item_id": "i3", "specialty": "cardio",
         "concept_tags": ["cardio", "valve"], "correct": True},
    ]
    for s in signals:
        resp = client.post(f"{BASE}/signals", json=s)
        assert resp.status_code == 201

    r = client.get(f"{BASE}/recommendations/next", params={"user_id": "u1"})
    assert r.status_code == 200
    data = r.json()
    assert data["user_id"] == "u1"
    rec_ids = [rec["item_id"] for rec in data["recommendations"]]
    # i3 (from neighbour u2, unseen by u1) should be recommended; seen items excluded
    assert "i3" in rec_ids
    assert "i1" not in rec_ids and "i2" not in rec_ids
    # algorithm-svc unreachable in tests -> local gaps
    assert data["gaps_source"] == "local"


def test_related_items():
    r = client.get(f"{BASE}/items/i1/related")
    assert r.status_code == 200
    related = r.json()["related"]
    ids = [x["item_id"] for x in related]
    assert "i1" not in ids
    # i2 and i3 share the "cardio" tag with i1
    assert any(x["item_id"] == "i2" for x in related)


def test_related_unknown_item_404():
    r = client.get(f"{BASE}/items/does-not-exist/related")
    assert r.status_code == 404
