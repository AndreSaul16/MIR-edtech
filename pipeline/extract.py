"""PDF text in reading order; conservative regex first, targeted LLM fallback."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import re
import unicodedata
from pathlib import Path
from typing import Any

import pymupdf as fitz

from .common import Paths, cli_error, fingerprint, image_refs, read_json, write_json
from .llm import make_client, model_name, structured_call
from .models import ExtractedQuestion

MARKER = re.compile(r"(?m)^\s*(\d{1,3})[.)]\s+(?=\S)")
SCHEMA = {"type": "object", "additionalProperties": False,
          "properties": {"preguntas": {"type": "array", "items": ExtractedQuestion.model_json_schema()}},
          "required": ["preguntas"]}


def page_text(page: fitz.Page) -> str:
    """Read two columns separately, excluding repetitive margins (not clinical images)."""
    native = page.get_text()
    if "ADVERTENCIA IMPORTANTE" in native and "CUADERNO DE EXAMEN" in native:
        return ""  # The eight numbered cover instructions are not questions 1–8.
    blocks = page.get_text("blocks")
    usable = [b for b in blocks if b[6] == 0 and b[1] > 28 and b[3] < page.rect.height - 26]
    mid = page.rect.width / 2
    left = [b for b in usable if b[0] < mid - 15 and b[2] < mid + 30]
    right = [b for b in usable if b[0] >= mid - 15]
    # Wide text means a one-column document or a cover; use native sorted text.
    if left and right and len(left) + len(right) == len(usable):
        return "\n".join(b[4] for col in (left, right) for b in sorted(col, key=lambda b: (b[1], b[0])))
    # Some PDFs put both columns in a single text block. A clear word gutter still
    # lets us read each column independently (including questions continuing on a new page).
    words = [w for w in page.get_text("words") if w[1] > 28 and w[3] < page.rect.height - 26]
    if (len(words) >= 60 and sum(w[0] < mid < w[2] for w in words) < len(words) * 0.03
            and sum(w[2] < mid for w in words) >= 20 and sum(w[0] > mid for w in words) >= 20):
        return "\n".join(page.get_text(clip=fitz.Rect(x0, 28, x1, page.rect.height - 26))
                         for x0, x1 in ((0, mid), (mid, page.rect.width)))
    return "\n".join(b[4] for b in sorted(usable, key=lambda b: (b[1], b[0])))


# Compuestos cuyo guion es ortográfico aunque el PDF parta la línea justo ahí. Lista cotejada
# con los cinco cuadernos; el resto de los guiones a final de línea separan sílabas.
COMPOUNDS = {
    "fc-épsilon", "alanina-aminotransferasa", "aspartato-aminotransferasa", "ckd-epi", "bi-rads",
    "axilo-subclavia", "angiotensina-aldosterona", "timo-independiente", "anti-centrómero",
    "anti-desmogleína", "moderada-grave", "moderado-grave", "ventilación-perfusión",
    "post-tiroidectomía", "post-esplenectomía", "inguino-crural", "anatomo-patológico",
    "amoxicilina-clavulánico", "enalapril-hidroclorotiazida", "líquido-aire",
    "differentiation-associated",
}
LINE_HYPHEN = re.compile(r"(\w+)([-\u00ad])[^\S\n]*\n\s*(\w+)")


def join_line_hyphen(match: re.Match) -> str:
    """Une la palabra partida; conserva el guion de rangos (2-3), siglas (anti-TNF) y compuestos."""
    left, hyphen, right = match.groups()
    real = hyphen == "-" and (
        left[-1].isdigit() or right[0].isdigit()
        or (right[0].isupper() and not left.isupper())
        or (left.isupper() and right[0].isupper() and right[-1].isdigit())
        or f"{left}-{right}".lower() in COMPOUNDS)
    return f"{left}{'-' if real else ''}{right}"


def clean_text(value: str) -> str:
    value = re.sub(r"[\ufb00-\ufb06]", lambda m: unicodedata.normalize("NFKC", m[0]), value)
    value = re.sub(r"(?m)^\s*P[aá]gina:\s*\d+(?:\s+de\s+\d+)?\s*$", "", value, flags=re.I)
    value = re.sub(r"(?m)^.*(?:PROHIBIDA LA REPRODUCCI[ÓO]N|--MEDICINA-|MEDICINA \d{4}).*$", "", value)
    # Folios sueltos en su propia línea: «- 8 -» (2022) y «32 de 34» (2024).
    value = re.sub(r"(?m)^[^\S\n]*(?:-\s*\d{1,3}\s*-|\d{1,3} de \d{1,3})[^\S\n]*$", "", value)
    value = LINE_HYPHEN.sub(join_line_hyphen, value)
    return re.sub(r"\s+", " ", value).strip()


def parse_segment(num: int, text: str) -> dict | None:
    markers = [m for m in MARKER.finditer(text) if int(m[1]) in (1, 2, 3, 4)]
    if [int(m[1]) for m in markers] != [1, 2, 3, 4]:
        return None
    stem = clean_text(text[:markers[0].start()])
    options = [clean_text(text[m.end():markers[i + 1].start() if i < 3 else len(text)])
               for i, m in enumerate(markers)]
    refs = image_refs(stem)
    if not stem or any(not option for option in options) or len(refs) > 1:
        return None
    return ExtractedQuestion(num=num, enunciado=stem, opciones=options,
                             imagen_ref=refs[0] if refs else None).model_dump()


def regex_split(text: str, expected: int = 210) -> tuple[dict[int, dict], dict[int, int]]:
    markers = list(MARKER.finditer(text))
    starts: dict[int, re.Match] = {}
    # Option labels cannot be >= 5. Duplicate question labels are ambiguous.
    for num in range(5, expected + 1):
        hits = [m for m in markers if int(m[1]) == num and "." in m[0]
                and MARKER.match(text, m.end()) is None]
        if len(hits) == 1:
            starts[num] = hits[0]
    # Resolve questions 1–4 backwards; distinguish their labels from option numbers.
    for num in range(min(4, expected), 0, -1):
        end = starts[num + 1].start() if num + 1 in starts else len(text)
        hits = [m for m in markers if int(m[1]) == num and m.start() < end
                and parse_segment(num, text[m.end():end]) is not None]
        if len(hits) == 1:
            starts[num] = hits[0]
    parsed = {}
    for num, start in starts.items():
        # Missing next label makes this segment unsafe. The LLM gets its page context.
        if num < expected and num + 1 not in starts:
            continue
        end = starts[num + 1].start() if num < expected else len(text)
        result = parse_segment(num, text[start.end():end])
        if result is not None:
            parsed[num] = result
    return parsed, {num: start.start() for num, start in starts.items()}


def extract_year(year: int, *, paths: Paths = Paths(), pages_per_chunk: int = 4,
                 regex_only: bool = False, client: Any = None, expected: int = 210) -> list[dict]:
    if pages_per_chunk < 2:
        raise ValueError("--pages-per-chunk debe ser >= 2 (una página de solapamiento)")
    with fitz.open(paths.raw(year) / "examen.pdf") as doc:
        cover = "\n".join(p.get_text(sort=True) for p in list(doc)[:2])
        versions = re.findall(r"VERSI[ÓO]N\s*[:\-]?\s*(\d+)", cover, re.I)
        if not versions or any(int(v) != 0 for v in versions):
            raise ValueError("El PDF debe identificar explícitamente MEDICINA versión 0")
        if "MEDICINA" not in cover.upper():
            raise ValueError("El PDF no es de MEDICINA")
        pages = [page_text(page) for page in doc]
    if not any(MARKER.search(page) for page in pages):
        raise ValueError("PDF sin preguntas legibles; necesita OCR/revisión manual")
    work = paths.work(year)
    write_json(work / "pages.json", pages)
    text = "\n\f\n".join(pages)
    questions, offsets = regex_split(text, expected)
    regex_parsed = sorted(questions)
    override_path = paths.pipeline / "overrides" / f"{year}.json"
    overridden = []
    if override_path.exists():
        import hashlib
        override = read_json(override_path)
        if override.get("pdf_sha256") != hashlib.sha256((paths.raw(year) / "examen.pdf").read_bytes()).hexdigest():
            raise ValueError("La transcripción revisada no corresponde al SHA256 del PDF")
        if not override.get("review"):
            raise ValueError("La transcripción necesita procedencia/revisión")
        for item in override["preguntas"]:
            checked = ExtractedQuestion.model_validate(item).model_dump()
            num = checked["num"]
            if not 1 <= num <= expected or num in overridden:
                raise ValueError("Número duplicado/fuera de rango en overrides")
            if image_refs(checked["enunciado"]) != ([] if checked["imagen_ref"] is None else [checked["imagen_ref"]]):
                raise ValueError("imagen_ref no coincide con la transcripción revisada")
            questions[num] = checked
            overridden.append(num)
    missing = sorted(set(range(1, expected + 1)) - questions.keys())
    write_json(work / "regex-report.json", {"parsed": regex_parsed, "overrides": overridden, "unresolved": missing})
    print(f"{year}: regex {len(regex_parsed)}/{expected}; transcripciones {overridden}; pendientes {missing}")
    if missing and regex_only:
        write_json(work / "preguntas-parciales.json", list(questions.values()))
        raise ValueError(f"Regex incompleta: {missing}; revisa regex-report.json o permite la API")
    bounds, pos = [], 0
    for page in pages:
        bounds.append((pos, pos + len(page)))
        pos += len(page) + 3
    model = model_name()
    for start in range(0, len(pages), pages_per_chunk - 1):
        if not missing:
            break
        stop = min(start + pages_per_chunk, len(pages))
        targets = []
        for num in missing:
            before = max((n for n in offsets if n <= num), default=None)
            after = min((n for n in offsets if n > num), default=None)
            lo = offsets[before] if before else 0
            hi = offsets[after] if after else len(text)
            if hi >= bounds[start][0] and lo <= bounds[stop - 1][1]:
                targets.append(num)
        if not targets:
            continue
        chunk = "\n\n".join(f"PÁGINA {i + 1}\n{pages[i]}" for i in range(start, stop))
        prompt = ("Transcribe preguntas MIR oficiales, sin resolverlas ni completar texto ausente. "
                  "Devuelve SOLO las preguntas completas de esta lista: " + str(targets) + ". "
                  "Cada una tiene num, enunciado literal, exactamente cuatro opciones literales "
                  "en su orden e imagen_ref (n de IMAGEN n, o null). Si falta texto, omite la pregunta. "
                  "No incluyas cabeceras/pies ni inventes preguntas.\n\n" + chunk)
        key = fingerprint("extract-v1", chunk, targets, SCHEMA, model)
        cache = work / "extract" / f"pages-{start + 1}-{stop}-{key}.json"
        if cache.exists():
            result = read_json(cache)
        else:
            client = client or make_client()
            result = structured_call(client, prompt=prompt, schema=SCHEMA, stage="extract",
                                     item=f"{year}/pages-{start + 1}-{stop}", model=model,
                                     log_path=paths.pipeline / "work" / "costs.jsonl", max_tokens=16000)
        # Revalidate cached results too; never use unexpected/duplicate numbers or image refs.
        seen = set()
        checked_items = []
        for item in result["preguntas"]:
            checked = ExtractedQuestion.model_validate(item).model_dump()
            if checked["num"] not in targets or checked["num"] in seen:
                raise ValueError("La extracción LLM devolvió números inesperados/duplicados")
            if image_refs(checked["enunciado"]) != ([] if checked["imagen_ref"] is None else [checked["imagen_ref"]]):
                raise ValueError("imagen_ref no coincide con el texto transcrito")
            seen.add(checked["num"])
            checked_items.append(checked)
        write_json(cache, {"preguntas": checked_items})
        for item in checked_items:
            questions[item["num"]] = item
        missing = sorted(set(range(1, expected + 1)) - questions.keys())
    if missing:
        raise ValueError(f"Faltan preguntas completas: {missing}; no se publica contenido parcial")
    result = [questions[n] for n in range(1, expected + 1)]
    write_json(work / "preguntas-extraidas.json", result)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027))
    parser.add_argument("--regex-only", action="store_true", help="Nunca llama a la API")
    parser.add_argument("--pages-per-chunk", type=int, default=4)
    args = parser.parse_args()
    try:
        extract_year(args.year, pages_per_chunk=args.pages_per_chunk, regex_only=args.regex_only)
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
