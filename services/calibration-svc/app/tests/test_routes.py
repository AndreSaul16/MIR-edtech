"""Integration tests for calibration-svc endpoints (SQLite in-memory)."""
import numpy as np
from fastapi.testclient import TestClient

from app.calibration import simulate_responses
from app.main import app

client = TestClient(app)

BASE = "/api/v1/calibration"


def test_health():
    r = client.get(f"{BASE}/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def _rows_from_matrix(matrix, item_ids):
    rows = []
    for person in matrix:
        responses = {}
        for j, iid in enumerate(item_ids):
            v = person[j]
            if not np.isnan(v):
                responses[iid] = int(v)
        rows.append({"responses": responses})
    return rows


def test_run_calibration_and_fetch_item():
    true_params = [
        {"a": 1.0, "b": -1.0, "c": 0.2},
        {"a": 1.0, "b": 1.0, "c": 0.2},
    ]
    item_ids = ["itemA", "itemB"]
    R = simulate_responses(true_params, n_persons=300, seed=11)
    rows = _rows_from_matrix(R, item_ids)

    resp = client.post(f"{BASE}/calibration/run", json={"rows": rows})
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["converged"] in (True, False)
    assert len(body["items"]) == 2

    by_id = {it["item_id"]: it for it in body["items"]}
    # 300 responses each -> "calibrated" state (>= 200).
    assert by_id["itemA"]["state"] == "calibrated"
    assert by_id["itemA"]["n_responses"] == 300
    # itemB is harder than itemA.
    assert by_id["itemB"]["b"] > by_id["itemA"]["b"]

    got = client.get(f"{BASE}/calibration/items/itemA")
    assert got.status_code == 200
    assert got.json()["item_id"] == "itemA"
    assert got.json()["state"] == "calibrated"


def test_state_provisional_for_small_batch():
    true_params = [{"a": 1.0, "b": 0.0, "c": 0.2}]
    R = simulate_responses(true_params, n_persons=80, seed=5)
    rows = _rows_from_matrix(R, ["itemC"])
    resp = client.post(f"{BASE}/calibration/run", json={"rows": rows})
    assert resp.status_code == 201
    item = resp.json()["items"][0]
    # 80 responses -> provisional (50 <= n < 200).
    assert item["state"] == "provisional"
    assert item["n_responses"] == 80


def test_get_unknown_item_404():
    assert client.get(f"{BASE}/calibration/items/ghost").status_code == 404


def test_empty_run_400():
    assert client.post(f"{BASE}/calibration/run", json={"rows": []}).status_code == 400
