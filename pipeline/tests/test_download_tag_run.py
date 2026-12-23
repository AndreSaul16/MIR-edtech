import base64
import hashlib
import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from pipeline.answers import load_key
from pipeline.common import BASE, read_json, write_json
from pipeline.download import check_pdf, download_entry
from pipeline.run_year import publish_year, run_year
from pipeline.tag import load_blocks, tag_year
from pipeline.validate import load_taxonomy
from conftest import make_exam_pdf, make_key_pdf


def test_download_base64_validates_pdf_and_caches(paths):
    raw = paths.pipeline / "fixture.pdf"
    make_exam_pdf(raw)
    data = raw.read_bytes()
    entry = {"year": 2026, "convocatoria": 2025, "file": "examen.pdf", "kind": "examen",
             "format": "fse-base64-pdf", "url": "https://fse.sanidad.gob.es/example"}
    response = Mock()
    response.json.return_value = {"name": "Cuaderno_2025_M_0_C.pdf", "mimeType": "application/pdf",
                                  "content": base64.b64encode(data).decode()}
    response.url = entry["url"]
    downloader = Mock()
    downloader.fetch.return_value = response
    result = download_entry(entry, downloader, paths)
    assert result["status"] == "downloaded"
    assert (paths.raw(2026) / "examen.pdf").read_bytes() == data
    assert download_entry(entry, downloader, paths)["status"] == "cached"
    assert downloader.fetch.call_count == 1
    # Changed bytes invalidate the receipt and trigger a fresh validated download.
    (paths.raw(2026) / "examen.pdf").write_bytes(b"corrupt")
    assert download_entry(entry, downloader, paths)["status"] == "downloaded"
    assert downloader.fetch.call_count == 2


def test_download_missing_and_html_are_reported(paths):
    entry = {"year": 2026, "convocatoria": 2025, "file": "respuestas.pdf", "kind": "respuestas", "url": None}
    assert download_entry(entry, Mock(), paths)["status"] == "missing"
    entry["url"] = "https://fse.sanidad.gob.es/example"
    response = SimpleNamespace(content=b"<html>error</html>")
    downloader = Mock()
    downloader.fetch.return_value = response
    result = download_entry(entry, downloader, paths)
    assert result["status"] == "failed"
    assert "no es un PDF" in result["note"]
    assert not (paths.raw(2026) / "respuestas.pdf").exists()


def test_manifest_has_real_hosts_and_explicit_missing_pdf_entries():
    manifest = read_json(BASE / "sources.json")
    from urllib.parse import urlparse, parse_qs
    for year in range(2022, 2027):
        sources = [e for e in manifest["sources"] if e["year"] == year]
        assert len(sources) == 4
        for entry in sources:
            if entry["url"] is None:
                assert entry["file"] == "respuestas.pdf" and entry["note"]
            else:
                url = urlparse(entry["url"])
                assert url.hostname == "fse.sanidad.gob.es"
                assert parse_qs(url.query)["anyo"] == [str(year - 1)]
                assert parse_qs(url.query)["version"] == ["0"]


def test_key_json_requires_verified_provenance(paths):
    rows = [{f"{prefix}_{i}": str(row + 1 + 42 * i) if prefix == "V" else "2"
             for i in range(5) for prefix in ("V", "RC")} for row in range(42)]
    data = paths.raw(2026) / "respuestas.json"
    write_json(data, rows)
    receipt = {"url": "https://fse.sanidad.gob.es/hera/api/datos/convocatoria/getHojaRespuestas?titulacion=M&anyo=2025&version=0",
               "definitive": True, "sha256": hashlib.sha256(data.read_bytes()).hexdigest()}
    write_json(data.with_suffix(".json.source.json"), receipt)
    assert len(load_key(2026, paths=paths)) == 210
    rows[0]["RC_0"] = "4"
    write_json(data, rows)
    with pytest.raises(ValueError, match="procedencia oficial"):
        load_key(2026, paths=paths)


def test_tag_manual_blocks_sample_and_no_api(paths, questions):
    write_json(paths.work(2026) / "preguntas-imagenes.json", questions)
    write_json(paths.work(2026) / "tags.json", {str(q["num"]): {"asignatura": q["asignatura"], "tema": q["tema"]} for q in questions})
    write_json(paths.pipeline / "blocks.json", {"years": {"2026": [{"start": 1, "end": 210, "asignatura": "Cardiología"}]}})
    result = tag_year(2026, paths=paths, no_llm=True)
    assert len(result) == 210
    sample = (paths.work(2026) / "revisar.md").read_text()
    assert sample.count("## 2026-") == 20
    assert result == read_json(paths.stage(2026) / "preguntas-2026.json")


def test_tag_llm_cannot_invent_topic_or_switch_reviewed_block(paths, question, client_factory):
    write_json(paths.work(2026) / "preguntas-imagenes.json", [question])
    write_json(paths.pipeline / "blocks.json", {"years": {"2026": [{"start": 1, "end": 1, "asignatura": "Cardiología"}]}})
    client = client_factory({"asignatura": "Cardiología", "tema": "Arritmias"})
    assert tag_year(2026, paths=paths, client=client)[0]["tema"] == "Arritmias"
    assert tag_year(2026, paths=paths, client=client)[0]["tema"] == "Arritmias"
    assert client.messages.create.call_count == 1
    # A topic in a different subject is invalid even if it passes the union enum.
    write_json(paths.work(2026) / "tags.json", {"1": {"asignatura": "Cardiología", "tema": "Asma"}})
    with pytest.raises(ValueError, match="fuera de taxonomía"):
        tag_year(2026, paths=paths, no_llm=True)


def test_overlapping_blocks_are_rejected(paths):
    write_json(paths.pipeline / "blocks.json", {"years": {"2026": [
        {"start": 1, "end": 20, "asignatura": "Cardiología"},
        {"start": 20, "end": 30, "asignatura": "Digestivo"}]}})
    with pytest.raises(ValueError, match="solapados"):
        load_blocks(2026, paths, load_taxonomy(paths.content / "taxonomia.json"))


def test_publish_only_after_validation_and_raw_key_check(paths, questions):
    make_key_pdf(paths.raw(2026) / "respuestas.pdf")
    staged = paths.stage(2026) / "preguntas-2026.json"
    write_json(staged, questions[:-1])
    with pytest.raises(ValueError, match="Publicación bloqueada"):
        publish_year(2026, paths=paths)
    assert not (paths.content / staged.name).exists()
    questions[0]["correcta"] = 3
    write_json(staged, questions)
    with pytest.raises(ValueError, match="plantilla definitiva original"):
        publish_year(2026, paths=paths)
    questions[0]["correcta"] = 2
    write_json(staged, questions)
    publish_year(2026, paths=paths)
    assert read_json(paths.content / staged.name) == questions


def test_orchestrator_stage_order_and_safe_defaults(monkeypatch, paths):
    calls = []
    for stage in ["extract_year", "answers_year", "images_year", "tag_year"]:
        monkeypatch.setattr("pipeline.run_year." + stage,
                            lambda *args, _stage=stage, **kwargs: calls.append((_stage, kwargs)))
    monkeypatch.setattr("pipeline.run_year.validate_file", lambda *args, **kwargs: calls.append(("validate", {})) or [])
    monkeypatch.setattr("pipeline.run_year.publish_year", lambda *args, **kwargs: calls.append(("publish", {})))
    run_year(2026, paths=paths, skip_download=True)
    assert [name for name, _ in calls] == ["extract_year", "answers_year", "images_year", "tag_year", "validate", "publish"]
    assert calls[0][1]["regex_only"] is True
    assert calls[3][1]["no_llm"] is True


def test_official_empty_image_placeholder_rejected(paths):
    import pymupdf as fitz
    with fitz.open() as doc:
        doc.new_page()
        data = doc.tobytes()
    entry = {"convocatoria": 2024, "kind": "imagenes"}
    with pytest.raises(ValueError, match="está vacío"):
        check_pdf(data, entry, "Cuaderno_2024_M_I.pdf")


def test_wrong_version_not_hidden_by_filename(paths):
    import pymupdf as fitz
    with fitz.open() as doc:
        page = doc.new_page()
        page.insert_text((50, 50), "MEDICINA 2025 VERSION: 3")
        data = doc.tobytes()
    with pytest.raises(ValueError, match="versión 0"):
        check_pdf(data, {"convocatoria": 2025, "kind": "examen"}, "Cuaderno_2025_M_0_C.pdf")


def test_versioned_reviewed_tags_survive_regeneration_and_beat_inferred_blocks(paths, question):
    write_json(paths.work(2026) / "preguntas-imagenes.json", [question])
    write_json(paths.pipeline / "blocks.json", {"years": {"2026": [{"start": 1, "end": 1, "asignatura": "Neumología"}]}})
    reviewed = paths.pipeline / "overrides/tags-2026.json"
    write_json(reviewed, {"1": {"asignatura": "Cardiología", "tema": "Arritmias"}})
    tagged = tag_year(2026, paths=paths, no_llm=True)[0]
    assert (tagged["asignatura"], tagged["tema"]) == ("Cardiología", "Arritmias")
    assert read_json(paths.work(2026) / "tag-report.json")["questions"]["1"]["method"] == "manual"
    # El bloque sigue mandando sobre una corrección local no versionada, y la taxonomía sobre todas.
    write_json(paths.work(2026) / "tags.json", {"1": {"asignatura": "Cardiología", "tema": "Pericardio"}})
    with pytest.raises(ValueError, match="bloque"):
        tag_year(2026, paths=paths, no_llm=True)
    (paths.work(2026) / "tags.json").unlink()
    write_json(reviewed, {"1": {"asignatura": "Cardiología", "tema": "Asma"}})
    with pytest.raises(ValueError, match="fuera de taxonomía"):
        tag_year(2026, paths=paths, no_llm=True)
