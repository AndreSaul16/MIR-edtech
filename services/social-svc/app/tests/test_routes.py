"""Integration tests via TestClient backed by in-memory SQLite."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _create_group(name="MIR 2026", owner="u-owner"):
    r = client.post(
        "/api/v1/social/groups",
        json={"name": name, "description": "grupo de estudio", "owner_id": owner},
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_health():
    r = client.get("/api/v1/social/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_group_crud_and_membership_flow():
    g = _create_group()
    gid = g["id"]
    assert g["member_count"] == 1  # owner auto-joined

    # join
    j = client.post(f"/api/v1/social/groups/{gid}/join", json={"user_id": "u2"})
    assert j.status_code == 201

    detail = client.get(f"/api/v1/social/groups/{gid}").json()
    assert detail["member_count"] == 2

    # idempotent join
    j2 = client.post(f"/api/v1/social/groups/{gid}/join", json={"user_id": "u2"})
    assert j2.status_code == 201
    assert client.get(f"/api/v1/social/groups/{gid}").json()["member_count"] == 2

    # leave
    lv = client.post(f"/api/v1/social/groups/{gid}/leave", json={"user_id": "u2"})
    assert lv.status_code == 204
    assert client.get(f"/api/v1/social/groups/{gid}").json()["member_count"] == 1

    # list
    assert any(x["id"] == gid for x in client.get("/api/v1/social/groups").json())


def test_get_unknown_group_404():
    assert client.get("/api/v1/social/groups/nope").status_code == 404


def test_cooperative_goal_progress_is_aggregate():
    gid = _create_group(name="Goals grp")["id"]
    r = client.post(
        f"/api/v1/social/groups/{gid}/goals",
        json={
            "title": "1000 preguntas juntos",
            "target_value": 1000,
            "contributions": {"u1": 300, "u2": 250, "u3": 200},
        },
    )
    assert r.status_code == 201
    prog = r.json()["progress"]
    assert prog["current_value"] == 750  # SUM of members
    assert prog["percent_complete"] == 75.0
    assert prog["contributor_count"] == 3
    assert prog["completed"] is False

    goals = client.get(f"/api/v1/social/groups/{gid}/goals").json()
    assert len(goals) == 1
    assert goals[0]["progress"]["current_value"] == 750


def test_messages_and_feed():
    gid = _create_group(name="Chat grp")["id"]
    client.post(
        f"/api/v1/social/groups/{gid}/messages",
        json={"user_id": "u1", "body": "hola equipo"},
    )
    client.post(
        f"/api/v1/social/groups/{gid}/goals",
        json={"title": "meta", "target_value": 10, "contributions": {"u1": 5}},
    )
    msgs = client.get(f"/api/v1/social/groups/{gid}/messages").json()
    assert len(msgs) == 1
    assert msgs[0]["body"] == "hola equipo"

    feed = client.get(f"/api/v1/social/groups/{gid}/feed").json()
    kinds = {e["kind"] for e in feed}
    assert "message" in kinds and "goal" in kinds


def test_forum_threads_replies_and_votes():
    t = client.post(
        "/api/v1/social/forum/threads",
        json={
            "title": "Duda de cardiologia",
            "body": "como interpretar este ECG?",
            "author_id": "u1",
            "specialty": "cardiologia",
        },
    )
    assert t.status_code == 201
    tid = t.json()["id"]

    # list + filter
    threads = client.get(
        "/api/v1/social/forum/threads", params={"specialty": "cardiologia"}
    ).json()
    assert any(x["id"] == tid for x in threads)

    rep = client.post(
        f"/api/v1/social/forum/threads/{tid}/replies",
        json={"author_id": "u2", "body": "mira la onda P"},
    )
    assert rep.status_code == 201
    rid = rep.json()["id"]
    assert rep.json()["votes"] == 0

    up = client.post(f"/api/v1/social/forum/replies/{rid}/vote", json={"value": 1})
    assert up.status_code == 200
    assert up.json()["votes"] == 1

    down = client.post(f"/api/v1/social/forum/replies/{rid}/vote", json={"value": -1})
    assert down.json()["votes"] == 0


def test_reply_to_unknown_thread_404():
    r = client.post(
        "/api/v1/social/forum/threads/ghost/replies",
        json={"author_id": "u1", "body": "x"},
    )
    assert r.status_code == 404
