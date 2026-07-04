"""Integration tests via TestClient backed by in-memory SQLite."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_award_xp_persists_and_profile_is_retrievable():
    payload = {
        "user_id": "u-persist",
        "correct": True,
        "difficulty": 3.0,
        "response_time_ms": 2000,
        "current_streak": 4,
        "session_hour": 12,
    }
    r = client.post("/api/v1/gamification/award-xp", json=payload)
    assert r.status_code == 200
    data = r.json()
    assert data["user_id"] == "u-persist"
    assert data["xp_earned"] > 0
    assert data["total_xp"] == data["xp_earned"]
    assert data["streak_days"] == 1  # one day of activity
    assert data["streak_count"] == 5  # current_streak 4 + 1 correct

    # Profile now persisted and readable
    p = client.get("/api/v1/gamification/profile/u-persist")
    assert p.status_code == 200
    profile = p.json()
    assert profile["total_xp"] == data["total_xp"]
    assert profile["speed_answers"] == 1  # < 3000ms
    assert profile["last_activity_date"] is not None


def test_award_xp_accumulates_across_calls():
    for _ in range(3):
        client.post(
            "/api/v1/gamification/award-xp",
            json={"user_id": "u-accum", "correct": True, "response_time_ms": 15000},
        )
    p = client.get("/api/v1/gamification/profile/u-accum").json()
    assert p["total_xp"] == 30  # 3 * 10 base XP
    assert p["streak_days"] == 1  # still same calendar day


def test_wrong_answer_resets_speed_answers():
    client.post(
        "/api/v1/gamification/award-xp",
        json={"user_id": "u-wrong", "correct": True, "response_time_ms": 1000},
    )
    r = client.post(
        "/api/v1/gamification/award-xp",
        json={"user_id": "u-wrong", "correct": False},
    )
    assert r.json()["xp_earned"] == 0
    p = client.get("/api/v1/gamification/profile/u-wrong").json()
    assert p["speed_answers"] == 0


def test_profile_not_found_returns_404():
    r = client.get("/api/v1/gamification/profile/does-not-exist")
    assert r.status_code == 404


def test_badges_and_level_chart_endpoints():
    assert client.get("/api/v1/gamification/badges").status_code == 200
    chart = client.get("/api/v1/gamification/level-chart?max_level=5").json()
    assert len(chart) == 5
    assert chart[0]["level"] == 1
