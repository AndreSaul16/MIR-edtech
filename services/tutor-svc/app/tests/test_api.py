import json


async def test_health(client):
    r = await client.get("/api/v1/tutor/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


async def test_create_and_list_conversation(client):
    r = await client.post("/api/v1/tutor/conversations", json={"user_id": "u1", "title": "Cardio"})
    assert r.status_code == 201
    conv = r.json()
    assert conv["user_id"] == "u1"

    r = await client.get("/api/v1/tutor/conversations", params={"user_id": "u1"})
    assert r.status_code == 200
    assert len(r.json()) == 1


def _parse_sse(text: str):
    events = []
    for block in text.strip().split("\n\n"):
        block = block.strip()
        if block.startswith("data: "):
            events.append(json.loads(block[len("data: "):]))
    return events


async def test_send_message_streams_sse_and_persists(client):
    conv = (await client.post("/api/v1/tutor/conversations", json={"user_id": "u1"})).json()
    cid = conv["id"]

    r = await client.post(
        f"/api/v1/tutor/conversations/{cid}/messages",
        json={"content": "¿Cuáles son los criterios diagnósticos de la diabetes?"},
    )
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")

    events = _parse_sse(r.text)
    types = [e["type"] for e in events]
    assert "chunk" in types
    assert "citations" in types
    assert "nli" in types
    assert "done" in types

    done = next(e for e in events if e["type"] == "done")
    assert done["message_id"]
    assert done["nli_verified"] is True

    # Persistence: user + assistant messages stored.
    msgs = (await client.get(f"/api/v1/tutor/conversations/{cid}/messages")).json()
    roles = [m["role"] for m in msgs]
    assert roles == ["user", "assistant"]
    assistant = msgs[1]
    assert assistant["citations"]
    assert assistant["content"]

    return done["message_id"]


async def test_non_medical_message_is_rejected(client):
    conv = (await client.post("/api/v1/tutor/conversations", json={"user_id": "u2"})).json()
    cid = conv["id"]
    r = await client.post(
        f"/api/v1/tutor/conversations/{cid}/messages",
        json={"content": "¿Cuál es la capital de Francia?"},
    )
    events = _parse_sse(r.text)
    done = next(e for e in events if e["type"] == "done")
    assert done["nli_verified"] is False
    assert done["citations"] == []


async def test_feedback(client):
    conv = (await client.post("/api/v1/tutor/conversations", json={"user_id": "u3"})).json()
    cid = conv["id"]
    r = await client.post(
        f"/api/v1/tutor/conversations/{cid}/messages",
        json={"content": "¿Cómo se maneja la sepsis inicial?"},
    )
    events = _parse_sse(r.text)
    message_id = next(e for e in events if e["type"] == "done")["message_id"]

    fb = await client.post(
        f"/api/v1/tutor/messages/{message_id}/feedback",
        json={"rating": 1, "comment": "Útil"},
    )
    assert fb.status_code == 201
    assert fb.json()["rating"] == 1


async def test_feedback_missing_message_404(client):
    r = await client.post("/api/v1/tutor/messages/nope/feedback", json={"rating": 1})
    assert r.status_code == 404
