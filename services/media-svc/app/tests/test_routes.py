"""Integration tests via TestClient backed by in-memory SQLite."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _upload(item_id="item-1", kind="image", filename="scan.png", ct="image/png"):
    r = client.post(
        "/api/v1/media/upload",
        json={
            "item_id": item_id,
            "kind": kind,
            "filename": filename,
            "content_type": ct,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_health():
    r = client.get("/api/v1/media/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_upload_creates_pending_with_presigned_url():
    data = _upload()
    assert data["status"] == "pending"
    assert data["media_id"]
    assert data["upload_url"].startswith("http")
    assert "op=put" in data["upload_url"]
    assert data["get_url"].startswith("http")


def test_upload_rejects_invalid_kind():
    r = client.post(
        "/api/v1/media/upload",
        json={"item_id": "x", "kind": "hologram"},
    )
    assert r.status_code == 422


def test_confirm_marks_uploaded_and_records_metadata():
    up = _upload(item_id="item-confirm")
    r = client.post(
        f"/api/v1/media/{up['media_id']}/confirm",
        json={"content_type": "image/webp", "bytes": 20480},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "uploaded"
    assert body["content_type"] == "image/webp"
    assert body["bytes"] == 20480


def test_confirm_unknown_returns_404():
    r = client.post("/api/v1/media/nope/confirm", json={})
    assert r.status_code == 404


def test_list_item_media_returns_assets():
    up1 = _upload(item_id="item-list")
    _upload(item_id="item-list", kind="audio", filename="a.mp3", ct="audio/mpeg")
    r = client.get("/api/v1/media/items/item-list/media")
    assert r.status_code == 200
    assets = r.json()
    assert len(assets) == 2
    assert {a["kind"] for a in assets} == {"image", "audio"}


def test_delete_media_removes_it():
    up = _upload(item_id="item-del")
    d = client.delete(f"/api/v1/media/{up['media_id']}")
    assert d.status_code == 204
    r = client.get("/api/v1/media/items/item-del/media")
    assert r.json() == []


def test_delete_unknown_returns_404():
    r = client.delete("/api/v1/media/ghost")
    assert r.status_code == 404
