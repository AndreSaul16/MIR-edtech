"""Unit tests de la máquina de estados y los agentes deterministas."""

import asyncio

from app.consultation_graph import (
    ClinicalCase,
    ConsultationEngine,
    ConsultationState,
    new_progress,
)
from app.speech import FallbackSTT, FallbackTTS, get_stt, get_tts


def _sample_case() -> ClinicalCase:
    return ClinicalCase(
        case_id="c1",
        title="Test case",
        anamnesis_qa={"dolor": "Me duele la tripa", "fiebre": "Sí, 38"},
        key_questions=["dolor", "fiebre"],
        exploration_findings={"abdomen": "Blando pero doloroso"},
        key_explorations=["abdomen"],
        test_results={"hemograma": "Leucocitosis"},
        key_tests=["hemograma"],
        correct_diagnosis="Apendicitis aguda",
        diagnosis_keywords=["apendicitis"],
        differential=["gastroenteritis"],
    )


def test_full_transition_path():
    case = _sample_case()
    engine = ConsultationEngine(case)
    state = ConsultationState.ANAMNESIS.value
    progress = new_progress()

    # ANAMNESIS: el paciente responde desde su ficha.
    state, progress, r = engine.step(state, progress, "question", "tiene dolor?")
    assert state == "ANAMNESIS"
    assert r.responder == "patient"
    assert "duele" in r.text.lower()

    state, progress, r = engine.step(state, progress, "question", "tiene fiebre?")
    assert "38" in r.text

    # advance -> EXPLORATION
    state, progress, r = engine.step(state, progress, "advance", "")
    assert state == "EXPLORATION"

    state, progress, r = engine.step(state, progress, "exploration", "palpo el abdomen")
    assert r.responder == "patient"
    assert "doloroso" in r.text.lower()

    # advance -> TESTS
    state, progress, r = engine.step(state, progress, "advance", "")
    assert state == "TESTS"

    state, progress, r = engine.step(state, progress, "test", "pido un hemograma")
    assert r.responder == "lab"
    assert "leucocitosis" in r.text.lower()

    # advance -> DIAGNOSIS
    state, progress, r = engine.step(state, progress, "advance", "")
    assert state == "DIAGNOSIS"

    # diagnóstico correcto -> COMPLETED con reporte
    state, progress, r = engine.step(
        state, progress, "diagnosis", "creo que es una apendicitis aguda"
    )
    assert state == "COMPLETED"
    assert r.completed is True
    assert r.responder == "evaluator"
    assert r.report is not None
    assert r.report["diagnosis_correct"] is True
    # Cobertura total + diagnóstico correcto -> 100.
    assert r.report["scores"]["overall"] == 100.0


def test_evaluator_penalises_missing_coverage_and_wrong_dx():
    case = _sample_case()
    engine = ConsultationEngine(case)
    state = ConsultationState.ANAMNESIS.value
    progress = new_progress()

    # Salta directo a diagnóstico sin cubrir nada y con dx incorrecto.
    state, progress, _ = engine.step(state, progress, "advance", "")  # EXPLORATION
    state, progress, _ = engine.step(state, progress, "advance", "")  # TESTS
    state, progress, _ = engine.step(state, progress, "advance", "")  # DIAGNOSIS
    state, progress, r = engine.step(state, progress, "diagnosis", "es una gripe")

    assert state == "COMPLETED"
    report = r.report
    assert report["diagnosis_correct"] is False
    assert report["scores"]["overall"] < 100.0
    assert report["scores"]["diagnosis"] == 0.0
    assert "dolor" in report["coverage"]["missed_key_questions"]
    assert any("incorrecto" in f.lower() for f in report["feedback"])


def test_patient_deflects_unknown_question():
    case = _sample_case()
    engine = ConsultationEngine(case)
    _, _, r = engine.step(
        ConsultationState.ANAMNESIS.value, new_progress(), "question", "cuanto mide?"
    )
    # No hay keyword -> respuesta de fallback del paciente.
    assert r.responder == "patient"
    assert "no s" in r.text.lower()


def test_completed_is_terminal():
    case = _sample_case()
    engine = ConsultationEngine(case)
    state, progress, r = engine.step(
        ConsultationState.COMPLETED.value, new_progress(), "question", "hola"
    )
    assert state == "COMPLETED"
    assert r.completed is True


def test_stt_tts_fallback():
    stt = get_stt()
    tts = get_tts()
    assert isinstance(stt, FallbackSTT)
    assert isinstance(tts, FallbackTTS)

    # STT passthrough: bytes utf-8 -> texto.
    text = asyncio.run(stt.transcribe("dolor de cabeza".encode("utf-8")))
    assert text == "dolor de cabeza"

    # STT acepta base64 de utf-8.
    import base64

    b64 = base64.b64encode("tengo fiebre".encode("utf-8"))
    assert asyncio.run(stt.transcribe(b64)) == "tengo fiebre"

    # STT vacío -> "".
    assert asyncio.run(stt.transcribe(b"")) == ""

    # TTS placeholder: devuelve bytes del texto.
    out = asyncio.run(tts.synthesize("hola"))
    assert isinstance(out, bytes)
    assert out == b"hola"
