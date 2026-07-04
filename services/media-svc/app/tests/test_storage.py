"""Pure-logic tests for the deterministic local storage/processing fallbacks."""
from app.storage import LocalStorageBackend
from app.processing import NoopImageProcessor


def test_local_backend_is_deterministic():
    backend = LocalStorageBackend("http://localhost:8018/local-storage")
    a = backend.presign_put("item1/abc.png", "image/png")
    b = backend.presign_put("item1/abc.png", "image/png")
    assert a == b  # deterministic
    assert a.storage_key == "item1/abc.png"
    assert a.get_url == "http://localhost:8018/local-storage/item1/abc.png"
    assert "op=put" in a.upload_url


def test_local_backend_presign_get_matches_put_get_url():
    backend = LocalStorageBackend("http://localhost:8018/local-storage/")
    put = backend.presign_put("k/1.jpg")
    assert backend.presign_get("k/1.jpg") == put.get_url


def test_noop_processor_returns_source_unchanged():
    proc = NoopImageProcessor()
    result = proc.process("http://x/y.png", target_format="webp")
    assert result.processed is False
    assert result.format == "original"
    assert result.output_url == "http://x/y.png"
