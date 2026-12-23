import copy
import json
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from PIL import Image

from pipeline.common import read_json, write_json
from pipeline.explain import (build_prompt, explain_question, explain_year, official_clue,
                              validate_explanation, word_count)
from pipeline.llm import structured_call
from conftest import make_key_pdf, tool_response


def test_prompt_anchored_to_key_and_bibliography(question):
    prompt = build_prompt(question)
    assert "La correcta es la 2 según la plantilla definitiva. Explícala; no la discutas." in prompt
    assert question["bibliografia"] in prompt
    assert "Máximo 150 palabras" in prompt
    assert "No inventes etiquetas" not in prompt


def test_prompt_substitution_does_not_interpret_document_tokens(question):
    question["enunciado"] = "{{FEEDBACK}} {{KEY_RULE}}"
    assert "{{FEEDBACK}} {{KEY_RULE}}" in build_prompt(question)


def test_generation_verification_and_resume_without_calls(paths, question, explanation, client_factory):
    client = client_factory(explanation, {"ok": True, "motivo": "Coherente con la plantilla"})
    assert explain_question(question, client=client, paths=paths) == explanation
    assert client.messages.create.call_count == 2
    assert explain_question(question, client=client, paths=paths) == explanation
    assert client.messages.create.call_count == 2
    records = [json.loads(line) for line in (paths.pipeline / "work/costs.jsonl").read_text().splitlines()]
    assert [r["stage"] for r in records] == ["explain", "verify"]
    assert all(r["input_tokens"] == 100 and r["estimated_usd"] is None for r in records)


def test_verifier_rejects_then_regenerates_with_feedback(paths, question, explanation, client_factory):
    client = client_factory(explanation, {"ok": False, "motivo": "Distractor mal explicado"},
                            explanation, {"ok": True, "motivo": "Corregido"})
    result = explain_question(question, client=client, paths=paths)
    assert result["clave"] == official_clue(question)
    assert client.messages.create.call_count == 4
    third_call = client.messages.create.call_args_list[2].kwargs
    assert "Distractor mal explicado" in third_call["messages"][0]["content"][0]["text"]


def test_no_more_than_two_regenerations_or_unverified_output(paths, question, explanation, client_factory):
    responses = [item for _ in range(3) for item in (explanation, {"ok": False, "motivo": "Incoherente"})]
    client = client_factory(*responses)
    with pytest.raises(ValueError, match="tras 3 generaciones"):
        explain_question(question, client=client, paths=paths)
    assert client.messages.create.call_count == 6
    assert not list(paths.work(2026).glob("explain/*/accepted.json"))
    # Restart does not spend again on the same rejected content.
    with pytest.raises(ValueError, match="tras 3 generaciones"):
        explain_question(question, client=client, paths=paths)
    assert client.messages.create.call_count == 6


def test_changed_key_rejected_without_verifier(paths, question, explanation, client_factory):
    bad = dict(explanation, clave="La correcta es la 3 según la plantilla definitiva.")
    client = client_factory(bad, bad, bad)
    with pytest.raises(ValueError, match="clave"):
        explain_question(question, client=client, paths=paths)
    assert client.messages.create.call_count == 3


def test_image_is_sent_on_both_calls(paths, question, explanation, client_factory):
    question["imagen"] = "img/2026-img7.webp"
    image = paths.content / question["imagen"]
    image.parent.mkdir()
    Image.new("RGB", (20, 20), "red").save(image, "WEBP")
    explanation["que_mirar"] = ["Observa el área señalada."]
    client = client_factory(explanation, {"ok": True, "motivo": "Coherente"})
    explain_question(question, client=client, paths=paths)
    for call in client.messages.create.call_args_list:
        block = call.kwargs["messages"][0]["content"][0]
        assert block["type"] == "image"
        assert block["source"]["media_type"] == "image/webp"
        assert block["source"]["data"]


def test_word_limit_and_only_image_questions_have_que_mirar(question, explanation):
    validate_explanation(explanation, question)
    explanation["que_mirar"] = ["Hallazgo inventado"]
    with pytest.raises(ValueError, match="solo se permite"):
        validate_explanation(explanation, question)
    explanation["que_mirar"] = []
    explanation["por_que_correcta"] = "palabra " * 151
    with pytest.raises(ValueError, match="demasiado larga"):
        validate_explanation(explanation, question)
    explanation["por_que_correcta"] = "Breve."
    explanation["visual"] = {"tipo": "tabla", "contenido": "texto " * 300}
    assert word_count(explanation) < 150
    validate_explanation(explanation, question)


def test_annulled_question_never_chooses_answer(question, explanation):
    question["correcta"] = None
    explanation.update(clave=official_clue(question), por_que_no={})
    validate_explanation(explanation, question)
    assert "No elijas una respuesta" in build_prompt(question)


def test_dry_run_no_client_no_output(paths, question, capsys):
    make_key_pdf(paths.raw(2026) / "respuestas.pdf")
    write_json(paths.content / "preguntas-2026.json", [question])
    explain_year(2026, paths=paths, dry_run=True)
    assert "La correcta es la 2" in capsys.readouterr().out
    assert not (paths.content / "explicaciones-2026.json").exists()
    assert not (paths.pipeline / "work/costs.jsonl").exists()


def test_content_cannot_override_key_even_in_dry_run(paths, question):
    make_key_pdf(paths.raw(2026) / "respuestas.pdf")
    question["correcta"] = 4
    write_json(paths.content / "preguntas-2026.json", [question])
    with pytest.raises(ValueError, match="plantilla definitiva original"):
        explain_year(2026, paths=paths, dry_run=True)


def test_verification_interruption_reuses_generation(paths, question, explanation, client_factory):
    client = client_factory(explanation)
    client.messages.create.side_effect = [tool_response(explanation), OSError("network failure")]
    with pytest.raises(OSError):
        explain_question(question, client=client, paths=paths)
    retry_client = client_factory({"ok": True, "motivo": "Coherente"})
    assert explain_question(question, client=retry_client, paths=paths) == explanation
    assert retry_client.messages.create.call_count == 1


def test_invalid_tool_result_and_truncation_are_logged(paths, client_factory):
    client = client_factory({"ok": "yes"})
    schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"]}
    import jsonschema
    with pytest.raises(jsonschema.ValidationError):
        structured_call(client, prompt="test", schema=schema, stage="test", item="1",
                        log_path=paths.pipeline / "work/costs.jsonl")
    assert json.loads((paths.pipeline / "work/costs.jsonl").read_text())["error"]


def test_cached_explanation_does_not_require_api_key(paths, question, explanation, client_factory):
    client = client_factory(explanation, {"ok": True, "motivo": "Coherente"})
    explain_question(question, client=client, paths=paths)
    assert explain_question(question, paths=paths) == explanation


def test_missing_key_does_not_exhaust_generation_attempts(paths, question):
    # Configuration failures must remain retriable once a key is provided.
    with pytest.raises(ValueError, match="Falta ANTHROPIC_API_KEY"):
        explain_question(question, paths=paths)
    assert not list(paths.work(2026).glob("explain/*/attempt-*.json"))


def test_cost_rates_are_configurable(paths, client_factory, monkeypatch):
    monkeypatch.setenv("MIR_INPUT_USD_PER_MTOK", "10")
    monkeypatch.setenv("MIR_OUTPUT_USD_PER_MTOK", "20")
    client = client_factory({"ok": True})
    log = paths.pipeline / "work/costs.jsonl"
    structured_call(client, prompt="test", schema={"type": "object"}, stage="test", item="1", log_path=log)
    assert json.loads(log.read_text())["estimated_usd"] == pytest.approx(0.002)
