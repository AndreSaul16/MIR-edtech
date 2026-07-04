def test_health_returns_200(client):
    response = client.get("/api/v1/virtual-patient/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    # Sin LangGraph instalado, corre la máquina de estados propia (fallback).
    assert body["consultation_backend"] == "fallback-state-machine"
    assert body["stt_backend"] == "fallback"
    assert body["tts_backend"] == "fallback"
