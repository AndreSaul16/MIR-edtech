from pathlib import Path

import pymupdf as fitz
import pytest
from PIL import Image

from pipeline.answers import merge_answers, parse_answer_text, parse_answers, parse_official_rows
from pipeline.images import link_images, render_images
from conftest import FIXTURES, make_key_pdf


def test_text_table_annulled_and_multicolumn():
    key = parse_answer_text((FIXTURES / "key.txt").read_text(), expected=4)
    assert key == {1: 2, 2: 4, 3: None, 4: 1}


@pytest.mark.parametrize("replacement", ["PROVISIONALES", "DEFINITIVAS VERSION: 1", "BORRADOR"])
def test_nondefinitive_or_wrong_version(replacement):
    text = (FIXTURES / "key.txt").read_text().replace("DEFINITIVAS", replacement)
    with pytest.raises(ValueError):
        parse_answer_text(text, expected=4)


def test_missing_key_row_never_means_annulled():
    text = (FIXTURES / "key.txt").read_text().replace("2 4", "")
    with pytest.raises(ValueError, match="ausente NO significa anulada"):
        parse_answer_text(text, expected=4)


def test_official_pdf_table_and_reserves(paths, questions):
    pdf = paths.raw(2026) / "respuestas.pdf"
    make_key_pdf(pdf)
    key = parse_answers(pdf)
    assert len(key) == 210
    key[13] = None
    result = merge_answers(2026, questions, key)
    assert result[12]["correcta"] is None
    assert result[199]["reserva"] is False
    assert result[200]["reserva"] is True
    assert result[209]["id"] == "2026-210"


def test_official_json_table_requires_explicit_cells():
    row = {f"{prefix}_{i}": " " for i in range(5) for prefix in ("V", "RC")}
    row.update(V_0="1", RC_0=" ", V_1="2", RC_1="4")
    assert parse_official_rows([row], expected=2) == {1: None, 2: 4}
    row.pop("RC_0")
    with pytest.raises(ValueError, match="Falta celda"):
        parse_official_rows([row], expected=2)


def make_images_pdf(path, duplicate=False):
    doc = fitz.open()
    cover = doc.new_page()
    cover.insert_text((50, 60), "Cuadernillo con 2 imagenes")
    page = doc.new_page(width=800, height=1200)
    page.insert_text((50, 60), "IMAGEN 7")
    page.draw_rect(fitz.Rect(50, 100, 750, 1150), color=(1, 0, 0), fill=(1, 0, 0))
    if duplicate:
        page = doc.new_page()
        page.insert_text((50, 60), "IMAGEN 7")
    doc.save(path)
    doc.close()


def test_shared_image_label_webp_and_no_inversion(tmp_path, question):
    pdf = tmp_path / "images.pdf"
    make_images_pdf(pdf)
    output = tmp_path / "out"
    mapping = render_images(pdf, 2026, output)
    assert mapping == {7: "img/2026-img7.webp"}
    with Image.open(output / mapping[7]) as image:
        assert image.format == "WEBP"
        assert max(image.size) <= 1600
        red, green, blue = image.convert("RGB").getpixel((image.width // 2, image.height // 2))
        assert red > 240 and green < 10 and blue < 10
    q = dict(question, enunciado="Texto IMAGEN 7", imagen_ref=7)
    linked = link_images([q, dict(q, num=2)], mapping)
    assert linked[0]["imagen"] == linked[1]["imagen"]


def test_duplicate_labels_fail(tmp_path):
    pdf = tmp_path / "images.pdf"
    make_images_pdf(pdf, duplicate=True)
    with pytest.raises(ValueError, match="duplicadas"):
        render_images(pdf, 2026, tmp_path / "out")


def test_missing_image_cannot_be_silently_published(question):
    with pytest.raises(ValueError, match="falta IMAGEN 3"):
        link_images([dict(question, enunciado="Texto IMAGEN 3", imagen_ref=3)], {})


def test_wrong_year_key_pdf_rejected_even_if_complete(paths):
    from pipeline.answers import load_key
    make_key_pdf(paths.raw(2026) / "respuestas.pdf", year=2024)
    with pytest.raises(ValueError, match="convocatoria 2025"):
        load_key(2026, paths=paths)
