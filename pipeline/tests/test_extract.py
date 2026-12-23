import pytest

from pipeline.common import read_json
from pipeline.extract import extract_year, parse_segment, regex_split
from conftest import make_exam_pdf


def text_question(num, *, image=False):
    stem = f"Texto de prueba {num}." + (" IMAGEN 9." if image else "")
    return f"{num}. {stem}\n" + "\n".join(f"{i}. Opcion {i}." for i in range(1, 5)) + "\n"


def test_regex_preserves_order_and_images():
    source = "Cabecera\n" + "\n".join(text_question(n, image=n == 3) for n in range(1, 211))
    result, _ = regex_split(source)
    assert len(result) == 210
    assert result[3]["imagen_ref"] == 9
    assert result[210]["opciones"] == [f"Opcion {i}." for i in range(1, 5)]


def test_regex_rejects_incomplete_or_ambiguous_options():
    assert parse_segment(1, "Texto\n1. A\n2. B\n4. D") is None
    assert parse_segment(1, "Texto IMAGEN 1 e IMAGEN 2\n1. A\n2. B\n3. C\n4. D") is None
    assert parse_segment(1, "Texto\n1. A\n2. B\n3. C\n4. D\n4. E") is None


def test_pdf_regex_never_calls_api(paths, client_factory):
    make_exam_pdf(paths.raw(2026) / "examen.pdf")
    client = client_factory()
    result = extract_year(2026, paths=paths, expected=6, client=client)
    assert len(result) == 6
    client.messages.create.assert_not_called()


def test_regex_only_fails_without_api(paths, client_factory):
    make_exam_pdf(paths.raw(2026) / "examen.pdf", broken=5)
    with pytest.raises(ValueError, match="Regex incompleta"):
        extract_year(2026, paths=paths, expected=6, regex_only=True)
    assert 5 in read_json(paths.work(2026) / "regex-report.json")["unresolved"]


def test_targeted_fallback_is_cached(paths, client_factory):
    make_exam_pdf(paths.raw(2026) / "examen.pdf", broken=5)
    replacement = {"num": 5, "enunciado": "Enunciado de prueba 5.",
                   "opciones": [f"Opcion de prueba {n}." for n in range(1, 5)], "imagen_ref": None}
    client = client_factory({"preguntas": [replacement]})
    result = extract_year(2026, paths=paths, expected=6, client=client)
    assert len(result) == 6
    assert client.messages.create.call_count == 1
    prompt = client.messages.create.call_args.kwargs["messages"][0]["content"][0]["text"]
    assert "esta lista: [5]" in prompt
    assert extract_year(2026, paths=paths, expected=6, client=client) == result
    assert client.messages.create.call_count == 1


def test_wrong_version_is_rejected(paths):
    import pymupdf as fitz
    raw = paths.raw(2026)
    raw.mkdir(parents=True)
    with fitz.open() as doc:
        page = doc.new_page()
        page.insert_text((50, 50), "MEDICINA VERSION: 3")
        doc.save(raw / "examen.pdf")
    with pytest.raises(ValueError, match="versión 0"):
        extract_year(2026, paths=paths, expected=6)


def test_numeric_option_values_are_not_question_boundaries():
    source = "\n".join(text_question(n) for n in range(1, 211))
    source = source.replace(text_question(41), "41. Texto de prueba.\n1.\n26.\n2.\n60.\n3.\n80.\n4.\n167.\n")
    parsed, _ = regex_split(source)
    assert len(parsed) == 210
    assert parsed[41]["opciones"] == ["26.", "60.", "80.", "167."]


def test_image_panels_plural_and_wrapped_labels():
    from pipeline.common import image_refs
    from pipeline.extract import clean_text
    assert image_refs("IMÁGENES 5a y 5b") == [5]
    assert image_refs("IMAGEN 12a y 12b") == [12]
    assert image_refs("IMA- GEN 24") == [24]
    assert image_refs("Imágenes 1 y 2") == [1, 2]
    assert clean_text("radio-\ngrafía (IMA-\nGEN 10a)") == "radiografía (IMAGEN 10a)"


def test_loose_folios_do_not_leak_into_the_last_option():
    from pipeline.extract import clean_text
    # 2022 numera las páginas «- 8 -»; las tres últimas, casi en blanco, dejan varios seguidos.
    assert clean_text("Atropina. \n\n \n- 8 - \n") == "Atropina."
    assert clean_text("Hidrocefalia. \n\n- 30 - \n\f\n \n- 31 - \n\f\n- 32 - \n") == "Hidrocefalia."
    # 2024 lleva además un segundo folio en la última página.
    assert clean_text("Causa inmediata. \n \n(--MEDICINA-0--34/36)\n32 de 34\n") == "Causa inmediata."
    # Dentro de una frase no son folios.
    assert clean_text("Mejoraron 32 de 34\npacientes; pH 7,2 - 7 - 8") == "Mejoraron 32 de 34 pacientes; pH 7,2 - 7 - 8"
    parsed = parse_segment(53, "Texto\n1. A\n2. B\n3. C\n4. Atropina. \n \n- 8 - \n")
    assert parsed["opciones"][3] == "Atropina."


def test_line_end_hyphen_is_kept_only_when_it_belongs_to_the_word():
    from pipeline.extract import clean_text
    # Perderlo en un rango cambia el dato clínico: «2-3 veces» pasaba a «23 veces».
    assert clean_text("ocurren 2-\n3 veces") == "ocurren 2-3 veces"
    assert clean_text("(N: 0-\n0,5), 140-\n180 mg/dL") == "(N: 0-0,5), 140-180 mg/dL"
    assert clean_text("anti-\nTNF y anti-\nIL12/23, HLA-\nB27") == "anti-TNF y anti-IL12/23, HLA-B27"
    assert clean_text("(CKD-\nEPI), BI-\nRADS 4A, Child-\nPugh") == "(CKD-EPI), BI-RADS 4A, Child-Pugh"
    assert clean_text("alanina-\naminotransferasa") == "alanina-aminotransferasa"
    # Separación silábica normal, también en mayúsculas o con guion blando.
    assert clean_text("INCO-\nRRECTA, (LA-\nBA), IMA-\nGEN 3") == "INCORRECTA, (LABA), IMAGEN 3"
    assert clean_text("cardio-\ngrama y diag\u00ad\nnóstico") == "cardiograma y diagnóstico"


def test_typographic_ligatures_are_expanded():
    from pipeline.extract import clean_text
    assert clean_text("di\ufb00erentiation-\nassociated") == "differentiation-associated"
