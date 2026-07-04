"""Tests del pipeline CoD+CoVe (lógica pura, sin BD)."""
import pytest

from app.generation import (
    generate_case,
    run_chain_of_density,
    run_chain_of_verification,
)
from app.llm import TemplateCaseProvider, get_case_provider, reset_case_provider


@pytest.fixture(autouse=True)
def _reset_provider():
    reset_case_provider()
    yield
    reset_case_provider()


def test_fallback_provider_selected_without_keys():
    provider = get_case_provider()
    assert provider.is_fallback is True
    assert isinstance(provider, TemplateCaseProvider)


def test_cod_increases_density_each_pass():
    params = {"specialty": "cardiologia", "difficulty": 0.5}
    provider = TemplateCaseProvider()
    p0 = provider.densify(params, None, 0)
    p1 = provider.densify(params, p0, 1)
    p2 = provider.densify(params, p1, 2)
    # Cada pasada aumenta el nivel de densidad y la longitud del enunciado.
    assert p0["density_level"] == 1
    assert p2["density_level"] == 3
    assert len(p2["stem"]) > len(p1["stem"]) > len(p0["stem"])


def test_run_chain_of_density_completes_all_passes():
    case, passes = run_chain_of_density({"specialty": "nefrologia"}, passes=3)
    assert passes == 3
    assert case["density_level"] == 3
    assert case["specialty"] == "NEFRO"


def test_cove_passes_on_coherent_case():
    case, _ = run_chain_of_density({"specialty": "cardiologia"})
    ok, notes = run_chain_of_verification(case)
    assert ok is True, notes
    assert notes == []


def test_cove_flags_duplicate_options():
    case, _ = run_chain_of_density({"specialty": "cardiologia"})
    case["options"] = [
        {"label": "A", "text": "IECA"},
        {"label": "B", "text": "IECA"},
    ]
    ok, notes = run_chain_of_verification(case)
    assert ok is False
    assert any("duplicad" in n.lower() for n in notes)


def test_cove_flags_correct_answer_not_in_options():
    case, _ = run_chain_of_density({"specialty": "cardiologia"})
    case["correct_answer"] = "Z"
    ok, notes = run_chain_of_verification(case)
    assert ok is False


def test_cove_flags_short_stem():
    ok, notes = run_chain_of_verification(
        {"stem": "corto", "diagnosis": "x", "explanation": "y",
         "options": [{"label": "A", "text": "a"}, {"label": "B", "text": "b"}],
         "correct_answer": "A"}
    )
    assert ok is False
    assert any("Enunciado" in n for n in notes)


@pytest.mark.parametrize("specialty", ["cardiologia", "nefrologia", "neumologia", "endocrinologia"])
def test_generate_case_is_coherent_for_all_kb_topics(specialty):
    case = generate_case({"specialty": specialty, "difficulty": 0.4})
    assert case["cove_verified"] is True
    assert case["status"] == "draft"
    assert case["ai_generated"] is True
    assert case["correct_answer"] == "A"
    assert len(case["options"]) == 4


def test_unknown_specialty_falls_back_to_default_topic():
    case = generate_case({"specialty": "especialidad-inexistente"})
    assert case["cove_verified"] is True
    assert case["specialty"] == "CARD"  # fallback a cardiologia


def test_num_options_respected():
    case = generate_case({"specialty": "cardiologia", "num_options": 5})
    assert len(case["options"]) == 5
