import copy
import subprocess
import sys

import pytest

from pipeline.common import BASE, read_json, write_json
from pipeline.validate import load_taxonomy, validate_content


def check(questions, paths):
    return validate_content(questions, 2026, paths.content, load_taxonomy(paths.content / "taxonomia.json"))


def test_complete_year(questions, paths):
    assert check(questions, paths) == []


@pytest.mark.parametrize("field,value,message", [
    ("correcta", 0, "correcta"), ("correcta", True, "correcta"),
    ("correcta", "2", "correcta"), ("opciones", ["a", "b", "c"], "opciones"),
    ("opciones", ["a", "b", "c", "  "], "opciones"), ("reserva", True, "reserva"),
    ("tema", "Inventado", "taxonomía"), ("asignatura", "Desconocida", "taxonomía"),
    ("id", "2025-001", "id/año"), ("anio", 2025, "id/año"),
    ("enunciado", "  ", "enunciado"), ("num", "1", "num"),
    ("imagen", None, "omitirse"), ("extra", "x", "extra"),
])
def test_invalid_fields(questions, paths, field, value, message):
    questions[0][field] = value
    assert any(message in error for error in check(questions, paths))


def test_cancelled_answer_valid(questions, paths):
    questions[0]["correcta"] = None
    assert check(questions, paths) == []


def test_missing_duplicate_and_reserve(questions, paths):
    questions[0] = copy.deepcopy(questions[1])
    errors = check(questions, paths)
    assert any("Faltan números: [1]" in e for e in errors)
    assert any("duplicados: [2]" in e for e in errors)
    questions.pop()
    assert any("exactamente 210" in e for e in check(questions, paths))


def test_image_reference_presence_and_path(questions, paths):
    q = questions[0]
    q["enunciado"] += " Consulte la IMAGEN 3."
    assert any("falta imagen" in e for e in check(questions, paths))
    q["imagen"] = "img/2026-img3.webp"
    assert any("no existe" in e for e in check(questions, paths))
    image = paths.content / q["imagen"]
    image.parent.mkdir(parents=True)
    image.write_bytes(b"image-existence-fixture")
    assert check(questions, paths) == []
    q["imagen"] = "../../outside.webp"
    assert any("insegura" in e for e in check(questions, paths))
    q["imagen"] = "img/2026-img4.webp"
    assert any("debe apuntar" in e for e in check(questions, paths))


def test_symlink_escape_is_invalid(questions, paths, tmp_path):
    target = tmp_path / "outside.webp"
    target.write_bytes(b"fixture")
    image = paths.content / "img/2026-img1.webp"
    image.parent.mkdir()
    image.symlink_to(target)
    questions[0].update(enunciado="IMAGEN 1", imagen="img/2026-img1.webp")
    assert any("insegura" in e for e in check(questions, paths))


def test_cli_nonzero_with_clear_report(paths, questions):
    path = paths.content / "preguntas-2026.json"
    write_json(path, questions[:-1])
    result = subprocess.run([sys.executable, str(BASE / "validate.py"), str(path),
                             "--taxonomy", str(paths.content / "taxonomia.json")], capture_output=True, text=True)
    assert result.returncode == 1
    assert "exactamente 210" in result.stdout
    assert "210" in result.stdout


def test_taxonomy_closed_and_every_required_subject():
    taxonomy = load_taxonomy(BASE.parent / "content/taxonomia.json")
    assert len(taxonomy) >= 36
    for name in ["Cardiología", "ORL", "Bioética/Legal", "Paliativos", "Radiología", "Oncología"]:
        assert name in taxonomy
