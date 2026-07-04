"""Integración TestClient: casos, sesión, recorrido de estados, reporte y WS."""

import base64

BASE = "/api/v1/virtual-patient"


def test_seeded_cases_present(client):
    resp = client.get(f"{BASE}/cases")
    assert resp.status_code == 200
    cases = resp.json()
    # startup siembra 2 casos de ejemplo.
    assert len(cases) >= 2
    ids = {c["id"] for c in cases}
    assert "case-appendicitis-001" in ids


def test_create_case_and_full_http_flow(client):
    # 1. Crear un caso propio.
    payload = {
        "title": "Caso de prueba",
        "specialty": "general",
        "anamnesis_qa": {"dolor": "Me duele el pecho", "tabaco": "Fumo mucho"},
        "key_questions": ["dolor", "tabaco"],
        "exploration_findings": {"auscultacion": "Soplo sistólico"},
        "key_explorations": ["auscultacion"],
        "test_results": {"ecg": "Elevación del ST"},
        "key_tests": ["ecg"],
        "correct_diagnosis": "Infarto agudo de miocardio",
        "diagnosis_keywords": ["infarto"],
        "differential": ["angina"],
    }
    r = client.post(f"{BASE}/cases", json=payload)
    assert r.status_code == 201
    case_id = r.json()["id"]

    # 2. Iniciar sesión.
    r = client.post(f"{BASE}/sessions", json={"case_id": case_id, "user_id": "u1"})
    assert r.status_code == 201
    session = r.json()
    sid = session["id"]
    assert session["current_state"] == "ANAMNESIS"

    # 3. Recorrer los estados por HTTP.
    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "question", "content": "tiene dolor?"})
    body = r.json()
    assert body["responder"] == "patient"
    assert "pecho" in body["text"].lower()
    assert body["state"] == "ANAMNESIS"

    client.post(f"{BASE}/sessions/{sid}/message", json={"type": "question", "content": "fuma tabaco?"})

    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "advance"})
    assert r.json()["state"] == "EXPLORATION"

    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "exploration", "content": "auscultacion cardiaca"})
    assert "soplo" in r.json()["text"].lower()

    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "advance"})
    assert r.json()["state"] == "TESTS"

    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "test", "content": "solicito ecg"})
    assert "st" in r.json()["text"].lower()

    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "advance"})
    assert r.json()["state"] == "DIAGNOSIS"

    # 4. Emitir diagnóstico -> COMPLETED + reporte.
    r = client.post(f"{BASE}/sessions/{sid}/message", json={"type": "diagnosis", "content": "es un infarto agudo"})
    body = r.json()
    assert body["completed"] is True
    assert body["state"] == "COMPLETED"
    assert body["report"]["diagnosis_correct"] is True

    # 5. GET sesión: estado + transcript.
    r = client.get(f"{BASE}/sessions/{sid}")
    sdata = r.json()
    assert sdata["current_state"] == "COMPLETED"
    assert len(sdata["transcript"]) >= 6

    # 6. Reporte final.
    r = client.get(f"{BASE}/sessions/{sid}/report")
    assert r.status_code == 200
    report = r.json()
    assert report["score"] == 100.0
    assert report["report"]["diagnosis_correct"] is True
    assert isinstance(report["report"]["feedback"], list)


def test_report_conflict_before_completion(client):
    r = client.post(f"{BASE}/sessions", json={"case_id": "case-appendicitis-001", "user_id": "u2"})
    sid = r.json()["id"]
    r = client.get(f"{BASE}/sessions/{sid}/report")
    assert r.status_code == 409


def test_session_unknown_case_404(client):
    r = client.post(f"{BASE}/sessions", json={"case_id": "nope", "user_id": "x"})
    assert r.status_code == 404


def test_websocket_flow(client):
    # Sesión sobre un caso sembrado.
    r = client.post(f"{BASE}/sessions", json={"case_id": "case-appendicitis-001", "user_id": "ws"})
    sid = r.json()["id"]

    with client.websocket_connect(f"{BASE}/ws/session/{sid}") as ws:
        hello = ws.receive_json()
        assert hello["state"] == "ANAMNESIS"

        # Turno por audio base64 (STT fallback lo transcribe a texto).
        audio = base64.b64encode("tiene dolor?".encode("utf-8")).decode("ascii")
        ws.send_json({"type": "question", "audio": audio})
        resp = ws.receive_json()
        assert resp["responder"] == "patient"
        assert resp["transcribed"] == "tiene dolor?"
        # TTS fallback devuelve audio (placeholder) en base64.
        assert resp["audio"] is not None

        # Recorrer hasta el diagnóstico.
        ws.send_json({"type": "advance"})
        assert ws.receive_json()["state"] == "EXPLORATION"
        ws.send_json({"type": "advance"})
        assert ws.receive_json()["state"] == "TESTS"
        ws.send_json({"type": "advance"})
        assert ws.receive_json()["state"] == "DIAGNOSIS"

        ws.send_json({"type": "diagnosis", "content": "apendicitis aguda"})
        final = ws.receive_json()
        assert final["completed"] is True
        assert final["state"] == "COMPLETED"
        assert final["report"]["diagnosis_correct"] is True
