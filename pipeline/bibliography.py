"""Extract citation metadata from Sanidad's 2026 form, never its provisional answers."""
from __future__ import annotations

if __package__ in (None, ''):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = 'pipeline'

import argparse
import hashlib
import re
from datetime import datetime, timezone
from pathlib import Path

import pymupdf as fitz
import requests

from .classify import normalize
from .common import Paths, cli_error, read_json, write_json

NUMBER = re.compile(r'N\.[º°o]\s*de pregunta en el examen:\s*(\d+)', re.I)
REFERENCE = re.compile(r'Bibliograf[íi]a\s*\d*\s*:', re.I)
FIELDS = re.compile(r'(?m)^[ \t]*(Título|Autor/a|Editorial|Tomo|Año edición|Páginas[ \t]+referenciadas)[ \t]*[:.]?[ \t]*', re.I)
HEADERS = {'SECRETARÍA DE ESTADO', 'SECRETARÍA', 'DE ESTADO', 'DE SANIDAD', 'MINISTERIO',
           'MINISTERIO DE SANIDAD', 'DIRECCIÓN GENERAL', 'DIRECCIÓN', 'GENERAL',
           'DE ORDENACIÓN PROFESIONAL', 'SUBDIRECCIÓN GENERAL'}


def form_text(pdf: Path) -> str:
    with fitz.open(pdf) as doc:
        pages = []
        for page in doc:
            # Headers vary in height; cropping can delete question identifiers.
            lines = []
            for line in page.get_text(sort=True).splitlines():
                residue = line.strip()
                for header in sorted(HEADERS, key=len, reverse=True):
                    residue = residue.replace(header, '')
                if residue.strip() or not line.strip():
                    lines.append(line.strip())
            pages.append('\n'.join(lines))
    return '\n'.join(pages)


def citation_metadata(text: str) -> str | None:
    text = re.split(r'AUTOR/A\s+DE\s+LA\s+PREGUNTA\s*:', text, maxsplit=1, flags=re.I)[0]
    matches = list(FIELDS.finditer(text))
    if not matches:
        return None
    fields = []
    # A single official entry (q146) omits the Título label.
    prefix = text[:matches[0].start()].strip()
    if prefix and normalize(matches[0][1]) != 'titulo':
        fields.append('Título: ' + ' '.join(prefix.split()))
    for i, match in enumerate(matches):
        end = matches[i+1].start() if i+1 < len(matches) else len(text)
        value = text[match.end():end]
        if i == len(matches)-1:
            # Narrative justification follows the last field after a blank paragraph.
            # It is deliberately not published as either bibliography or explanation.
            value = re.split(r'\n[ \t]*\n', value, maxsplit=1)[0]
        value = ' '.join(value.split()).lstrip(': ')
        if value:
            fields.append(' '.join(match[1].split()) + ': ' + value)
    if not any(f.startswith('Título:') and f != 'Título:' for f in fields):
        return None  # Official empty reference slots are not invented.
    return '\n'.join(fields)


def parse_bibliography(text: str, questions: list[dict], *, expected: int = 210) -> tuple[dict, dict]:
    if 'FORMULARIO PREGUNTAS DE EXAMEN DEL AÑO 2025-26' not in text:
        raise ValueError('El formulario bibliográfico no identifica la convocatoria 2025-26')
    markers = list(NUMBER.finditer(text))
    nums = [int(m[1]) for m in markers]
    if len(nums) != expected or set(nums) != set(range(1, expected+1)):
        raise ValueError('Formulario bibliográfico incompleto o con preguntas duplicadas')
    by_num = {q['num']: q for q in questions}
    result, audit = {}, {}
    for i, marker in enumerate(markers):
        num = int(marker[1])
        segment = text[marker.end():markers[i+1].start() if i+1 < len(markers) else len(text)]
        segment = segment.split('FORMULARIO PREGUNTAS DE EXAMEN')[0]
        body = re.sub(r'^.*?Respuesta correcta:\s*[1-4]\s*', '', segment, count=1, flags=re.S)
        stem = re.search(r'(.*?)\s*Respuesta\s*[12]\b', body, re.S)
        if not stem:
            raise ValueError(f'{num}: falta enunciado para cotejar bibliografía')
        def words(value):
            value = normalize(value).replace('eeii', 'extremidades inferiores').replace('preclampsia', 'preeclampsia')
            value = value.replace('enunciado de la pregunta:', '')
            return set(re.findall(r'[a-z0-9]{3,}', value))
        a, b = words(stem[1]), words(by_num[num]['enunciado'])
        similarity = len(a & b) / max(1, min(len(a), len(b)))
        if similarity < 0.7:
            raise ValueError(f'{num}: la bibliografía no corresponde al enunciado ({similarity:.2f})')
        refs = [citation_metadata(t) for t in REFERENCE.split(segment)[1:]]
        refs = [r for r in refs if r]
        if refs:
            result[str(num)] = 'Bibliografía del formulario de Sanidad previo a impugnaciones:\n\n' + '\n\n'.join(refs)
        audit[str(num)] = {'references': len(refs), 'stem_similarity': round(similarity, 3),
                          'missing': not refs}
        if not refs:
            audit[str(num)]['note'] = 'Campos bibliográficos vacíos en el formulario; se omite bibliografia.'
    return result, audit


def bibliography_year(year: int, *, paths: Paths = Paths()) -> dict:
    config = read_json(paths.pipeline / 'sources.json').get('bibliography', {}).get(str(year))
    if not config:
        return {}
    pdf = paths.raw(year) / 'bibliografia-mirror.pdf'
    receipt = pdf.with_suffix('.pdf.source.json')
    if not pdf.exists():
        response = requests.get(config['url'], timeout=(15, 90))
        response.raise_for_status()
        if not response.content.startswith(b'%PDF-'):
            raise ValueError('La fuente bibliográfica no devuelve un PDF')
        pdf.parent.mkdir(parents=True, exist_ok=True)
        pdf.write_bytes(response.content)
    digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
    if digest != config['sha256']:
        raise ValueError('SHA256 del formulario bibliográfico distinto del documento revisado')
    write_json(receipt, dict(config, downloaded_at=datetime.now(timezone.utc).isoformat(), bytes=pdf.stat().st_size))
    refs, audit = parse_bibliography(form_text(pdf), read_json(paths.work(year) / 'preguntas-extraidas.json'))
    write_json(paths.work(year) / 'bibliografia.json', refs)
    write_json(paths.work(year) / 'bibliography-report.json', {'source': config, 'questions': audit,
               'note': 'Solo metadatos bibliográficos del formulario previo a impugnaciones. No se usan respuestas ni justificaciones. La clave definitiva prevalece, incluidas anuladas.'})
    print(f'{year}: {len(refs)} preguntas con bibliografía del formulario de Sanidad (copia redistribuida)')
    return refs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('year', type=int, choices=[2026])
    args = parser.parse_args()
    try:
        bibliography_year(args.year)
    except (ValueError, OSError, requests.RequestException) as exc:
        cli_error(exc)


if __name__ == '__main__':
    main()
