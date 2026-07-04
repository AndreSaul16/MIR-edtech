"""Integration tests via TestClient backed by in-memory SQLite."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _make(user_id: str, title: str = "Hola") -> dict:
    return {
        "user_id": user_id,
        "type": "xp_milestone",
        "title": title,
        "body": "cuerpo",
        "priority": "high",
        "channels": ["push", "in_app"],
        "metadata": {"k": "v"},
    }


def test_send_persists_and_is_listed():
    r = client.post("/api/v1/notifications/send", json=_make("u-notif"))
    assert r.status_code == 201
    body = r.json()
    assert body["user_id"] == "u-notif"
    assert body["read"] is False
    assert body["channels"] == ["push", "in_app"]
    assert body["created_at"]

    listed = client.get("/api/v1/notifications/u-notif")
    assert listed.status_code == 200
    data = listed.json()
    assert len(data) == 1
    assert data[0]["title"] == "Hola"


def test_unread_filter_and_mark_all_read():
    client.post("/api/v1/notifications/send", json=_make("u-read", "n1"))
    client.post("/api/v1/notifications/send", json=_make("u-read", "n2"))

    unread = client.get("/api/v1/notifications/u-read?unread_only=true").json()
    assert len(unread) == 2

    marked = client.put("/api/v1/notifications/u-read/read-all").json()
    assert marked["marked"] == 2

    unread_after = client.get("/api/v1/notifications/u-read?unread_only=true").json()
    assert unread_after == []


def test_preferences_defaults_then_persist():
    # No preferences yet -> defaults
    defaults = client.get("/api/v1/notifications/u-prefs/preferences").json()
    assert defaults["streak_reminders"] is True
    assert defaults["channels"] == ["in_app"]

    updated = client.put(
        "/api/v1/notifications/u-prefs/preferences",
        json={
            "channels": ["email"],
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "07:00",
            "streak_reminders": False,
            "xp_milestones": True,
            "study_reminders": False,
        },
    )
    assert updated.status_code == 200

    persisted = client.get("/api/v1/notifications/u-prefs/preferences").json()
    assert persisted["channels"] == ["email"]
    assert persisted["quiet_hours_start"] == "22:00"
    assert persisted["streak_reminders"] is False
    assert persisted["study_reminders"] is False


def test_list_empty_for_unknown_user():
    assert client.get("/api/v1/notifications/nobody").json() == []
