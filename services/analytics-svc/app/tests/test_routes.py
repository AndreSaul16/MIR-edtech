"""Integration tests via TestClient backed by in-memory SQLite."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _ev(**over) -> dict:
    base = {
        "user_id": "u-dash",
        "topic": "cardio",
        "question_id": "q1",
        "correct": True,
        "response_time_ms": 4000,
        "difficulty": 1.0,
        "ability_after": 0.5,
    }
    base.update(over)
    return base


def test_track_response_persists_and_counts():
    r1 = client.post("/api/v1/analytics/track-response", json=_ev())
    assert r1.status_code == 200
    assert r1.json()["status"] == "ingested"
    c1 = r1.json()["event_count"]
    r2 = client.post("/api/v1/analytics/track-response", json=_ev(correct=False, question_id="q2"))
    assert r2.json()["event_count"] == c1 + 1


def test_dashboard_aggregates_persisted_events():
    client.post("/api/v1/analytics/track-response", json=_ev(user_id="u-agg", correct=True, response_time_ms=2000))
    client.post("/api/v1/analytics/track-response", json=_ev(user_id="u-agg", correct=False, response_time_ms=6000, question_id="q9"))

    dash = client.get("/api/v1/analytics/dashboard/u-agg").json()
    assert dash["total_questions"] == 2
    assert dash["correct"] == 1
    assert dash["accuracy"] == 50.0
    assert dash["avg_response_time_ms"] == 4000
    assert "cardio" in dash["topic_breakdown"]
    assert dash["topic_breakdown"]["cardio"]["accuracy"] == 50.0
    # ability_after supplied -> timeline populated
    assert len(dash["ability_timeline"]) == 2


def test_dashboard_empty_user():
    d = client.get("/api/v1/analytics/dashboard/ghost").json()
    assert d["total_questions"] == 0
    assert d["message"] == "No data yet"


def test_cohort_analysis_calibration():
    client.post("/api/v1/analytics/track-response", json=_ev(user_id="a", topic="neuro", question_id="hard", correct=False))
    client.post("/api/v1/analytics/track-response", json=_ev(user_id="b", topic="neuro", question_id="hard", correct=False))
    client.post("/api/v1/analytics/track-response", json=_ev(user_id="c", topic="neuro", question_id="easy", correct=True))

    cohort = client.get("/api/v1/analytics/cohort/neuro").json()
    assert cohort["total_students"] == 3
    assert cohort["total_responses"] == 3
    # Hardest question first (highest empirical difficulty)
    assert cohort["question_calibration"][0]["question_id"] == "hard"
    assert cohort["question_calibration"][0]["empirical_difficulty"] == 1.0


def test_cohort_empty_topic():
    c = client.get("/api/v1/analytics/cohort/unknown-topic").json()
    assert c["total_students"] == 0
