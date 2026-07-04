"""Integration tests via TestClient backed by in-memory SQLite."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _index(item_id, specialty, stem, difficulty="medium", tags=None, source=None):
    payload = {
        "item_id": item_id,
        "specialty": specialty,
        "difficulty": difficulty,
        "stem": stem,
        "tags": tags or [],
        "source": source,
    }
    r = client.post("/api/v1/search/index", json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def test_health():
    r = client.get("/api/v1/search/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_index_and_search_ranks_relevant_first():
    _index("q1", "cardiologia", "insuficiencia cardiaca congestiva", tags=["ic"])
    _index("q2", "cardiologia", "insuficiencia cardiaca aguda insuficiencia")
    _index("q3", "endocrino", "diabetes mellitus tipo 2")

    r = client.get("/api/v1/search/search", params={"q": "insuficiencia cardiaca"})
    assert r.status_code == 200
    data = r.json()
    assert data["total"] == 2
    ids = [h["item_id"] for h in data["results"]]
    assert ids[0] == "q2"  # repeats query terms most
    assert "q3" not in ids
    assert data["results"][0]["score"] > 0


def test_search_filters_by_specialty_and_difficulty():
    _index("f1", "neuro", "cefalea tensional cronica", difficulty="easy")
    _index("f2", "neuro", "cefalea en racimos severa", difficulty="hard")

    r = client.get(
        "/api/v1/search/search",
        params={"q": "cefalea", "specialty": "neuro", "difficulty": "hard"},
    )
    data = r.json()
    ids = [h["item_id"] for h in data["results"]]
    assert ids == ["f2"]


def test_suggest_matches_substring():
    _index("s1", "digestivo", "hepatitis viral aguda")
    r = client.get("/api/v1/search/search/suggest", params={"q": "hepat"})
    assert r.status_code == 200
    texts = [s["text"] for s in r.json()["suggestions"]]
    assert any("hepatitis" in t for t in texts)


def test_index_upserts_existing_item():
    _index("u1", "cardiologia", "texto original")
    _index("u1", "cardiologia", "texto actualizado")
    r = client.get("/api/v1/search/search", params={"q": "actualizado"})
    ids = [h["item_id"] for h in r.json()["results"]]
    assert ids == ["u1"]


def test_browse_specialties_counts():
    r = client.get("/api/v1/search/browse/specialties")
    assert r.status_code == 200
    counts = {row["specialty"]: row["count"] for row in r.json()}
    # cardiologia indexed several times across tests
    assert counts.get("cardiologia", 0) >= 1


def test_me_continue_empty_for_unknown_user():
    r = client.get("/api/v1/search/me/continue", params={"user_id": "ghost"})
    assert r.status_code == 200
    assert r.json() == []
