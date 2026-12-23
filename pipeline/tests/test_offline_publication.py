"""Regression coverage for reviewed extraction, offline tagging and explicit image exceptions."""
import copy
import hashlib
import subprocess
import sys
from unittest.mock import Mock

import pytest

from pipeline.bibliography import citation_metadata, form_text, parse_bibliography
from pipeline.classify import KeywordClassifier
from pipeline.common import BASE, read_json, write_json
from pipeline.extract import extract_year, clean_text
from pipeline.images import link_images, images_year
from pipeline.run_year import publish_year, run_year
from pipeline.tag import tag_year
from pipeline.validate import load_taxonomy, validate_content
from conftest import make_exam_pdf, make_key_pdf


def test_reviewed_transcription_is_bound_to_pdf_and_reported(paths):
    pdf = paths.raw(2026) / 'examen.pdf'
    make_exam_pdf(pdf, broken=5)
    q = {'num': 5, 'enunciado': 'Texto revisado en PDF.',
         'opciones': ['Uno.', 'Dos con grado 2. Conservado.', 'Tres.', 'Cuatro.'], 'imagen_ref': None}
    override = {'pdf_sha256': hashlib.sha256(pdf.read_bytes()).hexdigest(),
                'review': {'page': 2, 'note': 'Cotejado con PDF.'}, 'preguntas': [q]}
    target = paths.pipeline / 'overrides/2026.json'
    write_json(target, override)
    result = extract_year(2026, paths=paths, expected=6, regex_only=True)
    assert result[4] == q
    assert read_json(paths.work(2026) / 'regex-report.json')['overrides'] == [5]
    override['pdf_sha256'] = 'wrong'
    write_json(target, override)
    with pytest.raises(ValueError, match='SHA256'):
        extract_year(2026, paths=paths, expected=6, regex_only=True)


def test_real_reviewed_2025_override_preserves_grade_and_question_boundary():
    q = read_json(BASE / 'overrides/2025.json')['preguntas'][0]
    assert q['num'] == 142 and len(q['opciones']) == 4
    assert 'mucositis grado 2. Hemodinamicamente' in q['opciones'][1]
    assert '143.' not in q['opciones'][3]
    assert q['opciones'][3].endswith('Neutrófilos 700/mm3.')
    assert clean_text('Metoclopramida.\nPagina: 3\n') == 'Metoclopramida.'


def test_pending_image_requires_explicit_opt_in_and_reports(paths, questions):
    q = questions[0]
    q.update(enunciado='Consulte la IMAGEN 7.', imagen_ref=7)
    with pytest.raises(ValueError, match='falta IMAGEN'):
        link_images(questions, {})
    linked = link_images(questions, {}, allow_missing_images=True)
    assert linked[0]['imagen_pendiente'] is True and 'imagen' not in linked[0]
    public = [{k: v for k, v in item.items() if k != 'imagen_ref'} for item in linked]
    taxonomy = load_taxonomy(paths.content / 'taxonomia.json')
    assert any('--allow-missing-images' in e for e in validate_content(public, 2026, paths.content, taxonomy))
    assert validate_content(public, 2026, paths.content, taxonomy, allow_missing_images=True) == []
    for value in [False, None, 1, 'true']:
        public[0]['imagen_pendiente'] = value
        assert validate_content(public, 2026, paths.content, taxonomy, allow_missing_images=True)
    public[0]['imagen_pendiente'] = True
    public[0]['enunciado'] = 'Sin referencia de imagen.'
    assert validate_content(public, 2026, paths.content, taxonomy, allow_missing_images=True)
    # Restoring an image removes the pending marker, including stale input paths.
    restored = link_images(linked, {7: 'img/2026-img7.webp'})
    assert 'imagen_pendiente' not in restored[0]
    write_json(paths.work(2026) / 'preguntas-clave.json', questions)
    images_year(2026, paths=paths, allow_missing_images=True)
    assert read_json(paths.work(2026) / 'missing-images.json')['pending'] == ['2026-001']


def test_pending_image_cannot_hide_multiple_references(question):
    with pytest.raises(ValueError, match='varias referencias'):
        link_images([dict(question, enunciado='IMÁGENES 1 y 2')], {}, allow_missing_images=True)


def test_cli_pending_image_lists_ids(paths, questions):
    questions[0].update(enunciado='IMAGEN 1', imagen_pendiente=True)
    f = paths.content / 'preguntas-2026.json'
    write_json(f, questions)
    command = [sys.executable, str(BASE / 'validate.py'), str(f), '--taxonomy', str(paths.content / 'taxonomia.json')]
    assert subprocess.run(command, capture_output=True).returncode == 1
    result = subprocess.run(command + ['--allow-missing-images'], capture_output=True, text=True)
    assert result.returncode == 0 and 'IMÁGENES PENDIENTES (1): 2026-001' in result.stdout


def test_publish_preserves_image_exception_and_still_enforces_key(paths, questions):
    make_key_pdf(paths.raw(2026) / 'respuestas.pdf')
    questions[0].update(enunciado='IMAGEN 1', imagen_pendiente=True)
    f = paths.stage(2026) / 'preguntas-2026.json'
    write_json(f, questions)
    with pytest.raises(ValueError, match='Publicación bloqueada'):
        publish_year(2026, paths=paths)
    publish_year(2026, paths=paths, allow_missing_images=True)
    assert read_json(paths.work(2026) / 'publish-report.json')['pending_images'] == ['2026-001']
    questions[0]['correcta'] = 4
    write_json(f, questions)
    with pytest.raises(ValueError, match='plantilla definitiva'):
        publish_year(2026, paths=paths, allow_missing_images=True)


def test_keyword_classifier_is_deterministic_key_independent_and_closed(question):
    taxonomy = load_taxonomy(BASE.parent / 'content/taxonomia.json')
    assert all('General' in topics for topics in taxonomy.values())
    aliases = read_json(BASE / 'keywords.json')
    assert set(aliases['subjects']) <= taxonomy.keys()
    for subject, topics in aliases['topics'].items():
        assert set(topics) <= set(taxonomy[subject])
    classifier = KeywordClassifier(taxonomy, aliases)
    q = dict(question, enunciado='Diabetes mellitus, insulina, HbA1c y metformina.', opciones=['a', 'b', 'c', 'd'])
    tag = classifier.classify(q)
    assert (tag['asignatura'], tag['tema']) == ('Endocrinología', 'Diabetes mellitus')
    assert 0 <= tag['confidence'] <= 1 and tag['matched']
    assert tag == classifier.classify(dict(q, correcta=4))
    unknown = dict(q, enunciado='Texto sin vocabulario especializado.', opciones=['a', 'b', 'c', 'd'])
    tag = classifier.classify(unknown, 'Cardiología')
    assert tag['asignatura'] == 'Cardiología' and tag['tema'] == 'General'
    assert tag['method'] == 'block'


def test_no_llm_tags_all_questions_and_writes_confidence_and_sample(paths, questions, monkeypatch):
    monkeypatch.setattr('pipeline.tag.make_client', Mock(side_effect=AssertionError('paid API')))
    write_json(paths.work(2026) / 'preguntas-imagenes.json', questions)
    result = tag_year(2026, paths=paths, no_llm=True)
    assert len(result) == 210
    assert result == tag_year(2026, paths=paths, no_llm=True)
    assert all(q['tema'] in load_taxonomy(paths.content / 'taxonomia.json')[q['asignatura']] for q in result)
    report = read_json(paths.work(2026) / 'tag-report.json')['questions']
    assert len(report) == 210 and all(0 <= t['confidence'] <= 1 for t in report.values())
    assert (paths.work(2026) / 'revisar.md').read_text().count('## 2026-') == 20
    assert all('confidence' not in q for q in result)  # Keep public question fields unchanged.


def test_bibliography_metadata_excludes_provisional_key_and_narrative(question):
    ref = 'Bibliografía 1:\nTítulo: Manual oficial.\nAutor/a: Autora.\nEditorial: Editora.\nTomo:\nAño edición: 2025\nPáginas referenciadas: 12-13\n\nJustificación: la respuesta es otra.'
    text = ('FORMULARIO PREGUNTAS DE EXAMEN DEL AÑO 2025-26\nN.º de pregunta en el examen: 1\n'
            'Respuesta correcta: 4\nEnunciado de la pregunta:\n' + question['enunciado'] + '\nRespuesta 1 a\n' + ref)
    refs, report = parse_bibliography(text, [question], expected=1)
    assert 'Título: Manual oficial.' in refs['1']
    assert 'Justificación' not in refs['1'] and 'Respuesta correcta' not in refs['1']
    assert report['1']['references'] == 1
    with pytest.raises(ValueError, match='incompleto'):
        parse_bibliography(text + '\nN.º de pregunta en el examen: 1\n', [question], expected=1)
    changed = text.replace(question['enunciado'], 'Tema completamente distinto sobre cromosomas genes.')
    with pytest.raises(ValueError, match='no corresponde'):
        parse_bibliography(changed, [question], expected=1)
    assert citation_metadata('\nAutor/a:\nEditorial\nTomo:\nAño edición:\nPáginas referenciadas:\n') is None
    assert 'Título: Otorrinolaringología.' in citation_metadata('Título. Otorrinolaringología.\nAutor/a: A\nAño edición: 1992\n')


def test_official_form_can_have_empty_references_without_inventing_them(question):
    text = ('FORMULARIO PREGUNTAS DE EXAMEN DEL AÑO 2025-26\nN.º de pregunta en el examen: 1\n'
            'Respuesta correcta: 4\nEnunciado de la pregunta:\n' + question['enunciado'] +
            '\nRespuesta 1 a\nBibliografía 1:\nTítulo:\nAutor/a:\nEditorial\nTomo:\nAño edición:\nPáginas referenciadas:\n')
    refs, report = parse_bibliography(text, [question], expected=1)
    assert refs == {} and report['1']['missing'] is True
    citation = citation_metadata('Título: Libro\nAutor/a: A\nPáginas referenciadas: 9\n\nAUTOR/A DE LA PREGUNTA: NOMBRE\n')
    assert 'NOMBRE' not in citation and 'DE LA PREGUNTA' not in citation


def test_official_audit_detects_replacement_with_a_provisional_table(paths):
    from pipeline.answers import load_key
    rows = [{f'{prefix}_{i}': str(row + 1 + 42*i) if prefix == 'V' else '2'
             for i in range(5) for prefix in ('V', 'RC')} for row in range(42)]
    f = paths.raw(2026) / 'respuestas.json'
    write_json(f, rows)
    digest = hashlib.sha256(f.read_bytes()).hexdigest()
    write_json(f.with_suffix('.json.source.json'), {'url': 'https://fse.sanidad.gob.es/hera/api/datos/convocatoria/getHojaRespuestas?titulacion=M&anyo=2025&version=0', 'definitive': True, 'sha256': digest})
    write_json(paths.pipeline / 'answer-audit.json', {'years': {'2026': {'sha256': digest, 'annulled': [13]}}})
    with pytest.raises(ValueError, match='post-impugnaciones'):
        load_key(2026, paths=paths)


def test_orchestrator_image_opt_in_propagates_without_enabling_llm(paths, monkeypatch):
    calls = {}
    monkeypatch.setattr('pipeline.run_year.download_year', lambda *args, **kwargs: [
        {'file': 'examen.pdf', 'status': 'cached'}, {'file': 'respuestas.json', 'status': 'cached'},
        {'file': 'imagenes.pdf', 'status': 'failed'}])
    for name in ['extract_year', 'answers_year', 'images_year', 'tag_year', 'validate_file', 'publish_year']:
        def stage(*args, _name=name, **kwargs):
            calls[_name] = kwargs
            return []
        monkeypatch.setattr('pipeline.run_year.' + name, stage)
    with pytest.raises(ValueError, match='Faltan fuentes'):
        run_year(2025, paths=paths)
    assert calls == {}
    run_year(2025, paths=paths, allow_missing_images=True)
    assert calls['extract_year']['regex_only'] is True
    assert calls['tag_year']['no_llm'] is True
    for name in ['images_year', 'validate_file', 'publish_year']:
        assert calls[name]['allow_missing_images'] is True
