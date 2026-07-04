"""
Integration tests for the algorithm-svc HTTP API (app/routes.py).

Endpoints use in-memory stores (no DB). Each test uses a unique user_id so the
module-level stores don't cross-contaminate between tests.
"""
import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

BASE = "/api/v1/algorithm"


def _uid():
    return f"user-{uuid.uuid4().hex[:8]}"


def _submit(payload):
    r = client.post(f"{BASE}/submit", json=payload)
    assert r.status_code == 200, r.text
    return r.json()


def test_submit_correct_fast_answer_high_rating():
    uid = _uid()
    body = _submit({
        "user_id": uid,
        "skill_id": "cardio",
        "item_id": "q1",
        "correct": True,
        "response_time_ms": 4000,   # fast -> easy (rating 4)
        "item_difficulty": 0.0,
        "item_discrimination": 1.5,
    })
    assert body["rating"] == 4
    assert body["recommended_ease"] == "ready_for_harder"
    assert body["state"] in {"review", "learning"}
    assert body["updated_ability"] > 0.0   # correct answer raises ability
    assert "correcta" in body["message"]


def test_submit_incorrect_answer_is_again_and_lowers_ability():
    uid = _uid()
    body = _submit({
        "user_id": uid,
        "skill_id": "cardio",
        "item_id": "q1",
        "correct": False,
        "response_time_ms": 8000,
        "item_difficulty": 0.0,
        "item_discrimination": 1.5,
    })
    assert body["rating"] == 1
    # Con FSRS-5 real, un "again" sobre una tarjeta nueva la deja en 'learning'
    # (el estado 'relearning' solo se alcanza desde 'review').
    assert body["state"] == "learning"
    assert body["recommended_ease"] == "needs_foundation"
    assert body["updated_ability"] < 0.0
    assert "incorrecta" in body["message"]


def test_submit_slow_correct_answer_needs_review():
    uid = _uid()
    body = _submit({
        "user_id": uid,
        "skill_id": "cardio",
        "item_id": "q1",
        "correct": True,
        "response_time_ms": 40000,  # ratio 0.375 -> hard (rating 2)
    })
    assert body["rating"] == 2
    assert body["recommended_ease"] == "needs_review"


def test_state_reflects_submitted_activity():
    uid = _uid()
    _submit({
        "user_id": uid,
        "skill_id": "renal",
        "item_id": "q9",
        "correct": True,
        "response_time_ms": 5000,
    })
    r = client.get(f"{BASE}/state/{uid}")
    assert r.status_code == 200
    state = r.json()
    assert f"{uid}:renal" in state["active_cards"]
    assert f"{uid}:renal" in state["active_skills"]
    assert isinstance(state["ability"], float)
    assert state["ability"] != 0.0


def test_state_empty_for_unknown_user():
    r = client.get(f"{BASE}/state/{_uid()}")
    assert r.status_code == 200
    state = r.json()
    assert state["ability"] == 0.0
    assert state["active_cards"] == []
    assert state["active_skills"] == []


def test_repeated_submits_update_mastery_probability():
    uid = _uid()
    last = None
    for _ in range(6):
        last = _submit({
            "user_id": uid,
            "skill_id": "resp",
            "item_id": "q1",
            "correct": True,
            "response_time_ms": 5000,
        })
    assert last["mastery_probability"] > 0.1  # grew from the 0.1 prior
    assert 0.0 <= last["mastery_probability"] <= 1.0


def test_recommend_returns_item_from_pool():
    uid = _uid()
    items = [
        {"item_id": "a", "difficulty": -2.0, "discrimination": 1.0},
        {"item_id": "b", "difficulty": 0.0, "discrimination": 1.5},
        {"item_id": "c", "difficulty": 2.0, "discrimination": 1.0},
    ]
    r = client.post(f"{BASE}/recommend", json={"user_id": uid, "items": items})
    assert r.status_code == 200
    body = r.json()
    assert body["recommended_item_id"] in {"a", "b", "c"}
    assert body["current_ability"] == 0.0  # unknown user starts at 0


def test_recommend_empty_pool_returns_none():
    r = client.post(f"{BASE}/recommend", json={"user_id": _uid(), "items": []})
    assert r.status_code == 200
    assert r.json()["recommended_item_id"] is None


def test_recommend_uses_current_ability_after_submits():
    uid = _uid()
    # Push ability up with several correct answers to a hard item.
    for _ in range(4):
        _submit({
            "user_id": uid,
            "skill_id": "s",
            "item_id": "q",
            "correct": True,
            "response_time_ms": 5000,
            "item_difficulty": 1.0,
            "item_discrimination": 1.5,
        })
    r = client.post(f"{BASE}/recommend", json={
        "user_id": uid,
        "items": [{"item_id": "x", "difficulty": 1.0, "discrimination": 1.5}],
    })
    assert r.status_code == 200
    assert r.json()["current_ability"] > 0.0
