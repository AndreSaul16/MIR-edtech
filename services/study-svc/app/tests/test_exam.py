from app.main import app
from app.tests.conftest import ALGO_OK


async def _create_exam(client, **overrides):
    payload = {
        "user_id": "u-1",
        "topics": ["cardiologia"],
        "num_questions": 2,
        "mode": "tutor",
    }
    payload.update(overrides)
    resp = await client.post("/api/v1/study/exam/create", json=payload)
    return resp


async def test_health(client):
    resp = await client.get("/api/v1/study/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "service": "study-svc"}


async def test_create_exam_from_pool(client):
    resp = await _create_exam(client, num_questions=3)
    assert resp.status_code == 201
    data = resp.json()
    assert data["exam_id"]
    assert data["status"] == "in_progress"
    assert data["num_questions"] == 3
    assert len(data["questions"]) == 3
    # Todas las preguntas son del topic solicitado.
    assert all(q["topic"] == "cardiologia" for q in data["questions"])
    # No se filtra la respuesta correcta al cliente.
    assert "correct_answer" not in data["questions"][0]


async def test_create_exam_from_body_questions(client):
    resp = await _create_exam(
        client,
        topics=[],
        questions=[
            {
                "question_id": "custom-1",
                "topic": "custom",
                "stem": "2+2?",
                "correct_answer": "B",
                "options": [{"label": "A", "text": "3"}, {"label": "B", "text": "4"}],
            }
        ],
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["num_questions"] == 1
    assert data["questions"][0]["question_id"] == "custom-1"


async def test_create_exam_no_questions_returns_422(client):
    resp = await _create_exam(client, topics=["inexistente"])
    assert resp.status_code == 422


async def test_submit_answer_correct_with_algorithm(client, mock_algorithm):
    mock = mock_algorithm(ALGO_OK)
    exam = (await _create_exam(client)).json()
    item = exam["questions"][0]  # q-card-001, correct = A

    resp = await client.post(
        f"/api/v1/study/exam/{exam['exam_id']}/submit-answer",
        json={"item_id": item["id"], "selected_answer": "A", "response_time_ms": 4200},
    )
    assert resp.status_code == 200
    fb = resp.json()
    assert fb["is_correct"] is True
    assert fb["correct_answer"] == "A"
    assert fb["fsrs_rating"] == 4
    assert fb["next_review"] == "2026-07-10T12:00:00"
    assert fb["recommended_ease"] == "ready_for_harder"
    assert fb["algorithm_available"] is True
    assert fb["explanation"]

    # algorithm-svc fue invocado con el payload esperado.
    mock.assert_awaited_once()
    sent = mock.await_args.args[0]
    assert sent["user_id"] == "u-1"
    assert sent["correct"] is True
    assert sent["skill_id"] == "cardiologia"

    # El evento Redis fue publicado.
    fake_publish = app.state.fake_publish
    fake_publish.assert_awaited_once()
    channel, message = fake_publish.await_args.args
    assert message["type"] == "study.answer_recorded"
    assert message["is_correct"] is True


async def test_submit_answer_incorrect(client, mock_algorithm):
    mock_algorithm(ALGO_OK)
    exam = (await _create_exam(client)).json()
    item = exam["questions"][0]  # correct = A

    resp = await client.post(
        f"/api/v1/study/exam/{exam['exam_id']}/submit-answer",
        json={"item_id": item["id"], "selected_answer": "C", "response_time_ms": 8000},
    )
    assert resp.status_code == 200
    assert resp.json()["is_correct"] is False


async def test_submit_answer_degrades_when_algorithm_down(client, mock_algorithm):
    # algorithm-svc devuelve None (no disponible) -> no rompe.
    mock_algorithm(None)
    exam = (await _create_exam(client)).json()
    item = exam["questions"][0]

    resp = await client.post(
        f"/api/v1/study/exam/{exam['exam_id']}/submit-answer",
        json={"item_id": item["id"], "selected_answer": "A", "response_time_ms": 1000},
    )
    assert resp.status_code == 200
    fb = resp.json()
    assert fb["is_correct"] is True
    assert fb["algorithm_available"] is False
    assert fb["fsrs_rating"] is None
    assert fb["next_review"] is None


async def test_submit_answer_unknown_item_404(client, mock_algorithm):
    mock_algorithm(ALGO_OK)
    exam = (await _create_exam(client)).json()
    resp = await client.post(
        f"/api/v1/study/exam/{exam['exam_id']}/submit-answer",
        json={"item_id": "does-not-exist", "selected_answer": "A", "response_time_ms": 1000},
    )
    assert resp.status_code == 404


async def test_get_exam_progress(client, mock_algorithm):
    mock_algorithm(ALGO_OK)
    exam = (await _create_exam(client, num_questions=2)).json()
    item = exam["questions"][0]
    await client.post(
        f"/api/v1/study/exam/{exam['exam_id']}/submit-answer",
        json={"item_id": item["id"], "selected_answer": "A", "response_time_ms": 1000},
    )

    resp = await client.get(f"/api/v1/study/exam/{exam['exam_id']}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["answered_count"] == 1
    assert data["correct_count"] == 1
    assert data["progress_pct"] == 50.0


async def test_get_exam_not_found(client):
    resp = await client.get("/api/v1/study/exam/nope")
    assert resp.status_code == 404


async def test_pause_and_resume(client, mock_algorithm):
    mock_algorithm(ALGO_OK)
    exam = (await _create_exam(client)).json()
    exam_id = exam["exam_id"]

    pause = await client.post(f"/api/v1/study/exam/{exam_id}/pause")
    assert pause.status_code == 200
    assert pause.json()["status"] == "paused"

    # No se puede responder mientras está pausado.
    item = exam["questions"][0]
    blocked = await client.post(
        f"/api/v1/study/exam/{exam_id}/submit-answer",
        json={"item_id": item["id"], "selected_answer": "A", "response_time_ms": 1000},
    )
    assert blocked.status_code == 409

    resume = await client.post(f"/api/v1/study/exam/{exam_id}/resume")
    assert resume.status_code == 200
    assert resume.json()["status"] == "in_progress"

    # Tras reanudar, se puede responder.
    ok = await client.post(
        f"/api/v1/study/exam/{exam_id}/submit-answer",
        json={"item_id": item["id"], "selected_answer": "A", "response_time_ms": 1000},
    )
    assert ok.status_code == 200


async def test_today_plan(client, mock_algorithm):
    mock_algorithm(ALGO_OK)
    # Examen 1: respondemos 1 pregunta -> genera un repaso con next_review pasado.
    past_algo = dict(ALGO_OK, next_review="2020-01-01T00:00:00")
    mock_algorithm(past_algo)
    exam = (await _create_exam(client, user_id="u-today", num_questions=2)).json()
    answered_item = exam["questions"][0]
    unanswered_item = exam["questions"][1]

    await client.post(
        f"/api/v1/study/exam/{exam['exam_id']}/submit-answer",
        json={"item_id": answered_item["id"], "selected_answer": "A", "response_time_ms": 1000},
    )

    resp = await client.get("/api/v1/study/today/u-today")
    assert resp.status_code == 200
    plan = resp.json()
    # El item respondido con next_review pasado aparece como repaso pendiente.
    review_ids = {c["item_id"] for c in plan["due_reviews"]}
    assert answered_item["id"] in review_ids
    # El item no respondido aparece como nuevo.
    new_ids = {c["item_id"] for c in plan["new_cards"]}
    assert unanswered_item["id"] in new_ids
    assert plan["total"] == len(plan["due_reviews"]) + len(plan["new_cards"])


async def test_today_plan_empty_for_unknown_user(client):
    resp = await client.get("/api/v1/study/today/ghost")
    assert resp.status_code == 200
    plan = resp.json()
    assert plan["total"] == 0
    assert plan["due_reviews"] == []
    assert plan["new_cards"] == []
