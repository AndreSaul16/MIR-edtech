from __future__ import annotations

import copy
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.common import BASE, Paths, read_json, write_json

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture(autouse=True)
def no_paid_api(monkeypatch):
    """A real Anthropic client is forbidden throughout the test suite."""
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    def forbidden(*args, **kwargs):
        raise AssertionError("Real paid API client attempted in tests")
    monkeypatch.setattr("anthropic.Anthropic", forbidden)


@pytest.fixture
def question():
    return read_json(FIXTURES / "question.json")


@pytest.fixture
def explanation():
    return read_json(FIXTURES / "explanation.json")


@pytest.fixture
def paths(tmp_path):
    p = Paths(tmp_path / "pipeline", tmp_path / "content")
    write_json(p.content / "taxonomia.json", read_json(BASE.parent / "content/taxonomia.json"))
    write_json(p.pipeline / "blocks.json", {"years": {str(y): [] for y in range(2022, 2027)}})
    return p


@pytest.fixture
def questions(question):
    return [dict(copy.deepcopy(question), id=f"2026-{num:03}", num=num, reserva=num > 200)
            for num in range(1, 211)]


def tool_response(payload, *, stop_reason="tool_use"):
    return SimpleNamespace(content=[SimpleNamespace(type="tool_use", name="deliver", input=payload)],
                           stop_reason=stop_reason, _request_id="mock-request",
                           usage=SimpleNamespace(input_tokens=100, output_tokens=50))


@pytest.fixture
def client_factory():
    def make(*payloads):
        client = Mock()
        client.messages.create.side_effect = [tool_response(p) for p in payloads]
        return client
    return make


def make_key_pdf(path, *, expected=210, year=2025, provisional=False):
    import pymupdf as fitz
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = fitz.open()
    page = doc.new_page()
    heading = "PROVISIONALES" if provisional else "DEFINITIVAS"
    page.insert_text((50, 50), f"MEDICINA {year} RESPUESTAS {heading} VERSION: 0")
    # Multiple number/answer columns, like the official table.
    for row in range(42):
        parts = []
        for col in range(5):
            num = row + 1 + 42 * col
            if num <= expected:
                parts.append(f"{num} 2")
        page.insert_text((50, 80 + row * 15), "    ".join(parts))
    doc.save(path)
    doc.close()


def make_exam_pdf(path, *, count=6, broken=None):
    import pymupdf as fitz
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = fitz.open()
    cover = doc.new_page()
    cover.insert_text((50, 70), "MEDICINA 2025 VERSION: 0")
    page = doc.new_page()
    lines = []
    for n in range(1, count + 1):
        lines.append(f"{n}. Enunciado de prueba {n}.")
        for option in range(1, 5):
            if n == broken and option == 3:
                lines.append("Tercera opcion con etiqueta rota.")
            else:
                lines.append(f"{option}. Opcion de prueba {option}.")
    page.insert_text((50, 70), "\n".join(lines), fontsize=10)
    doc.save(path)
    doc.close()
