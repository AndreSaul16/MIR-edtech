"""Parse only the definitive, version-zero official answer key; never infer missing rows."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import re
from pathlib import Path

import pymupdf as fitz

from .common import Paths, cli_error, read_json, write_json

VALUE = r"(?:[1-4]|0|[-–—]|ANULAD[AO])"
PAIR = re.compile(rf"(?<!\S)(\d{{1,3}})\s+({VALUE})(?!\S)", re.I)


def answer_value(value: str) -> int | None:
    token = value.upper().strip()
    if token in {"0", "-", "–", "—", "ANULADA", "ANULADO"}:
        return None
    if token not in {"1", "2", "3", "4"}:
        raise ValueError(f"Respuesta oficial desconocida: {value!r}")
    return int(token)


def parse_answer_text(text: str, *, expected: int = 210) -> dict[int, int | None]:
    if not re.search(r"DEFINITIV[AO]S?", text, re.I):
        raise ValueError("La plantilla no se identifica como DEFINITIVA; se rechaza la provisional")
    if re.search(r"PROVISIONAL", text, re.I):
        raise ValueError("Documento provisional: no se puede usar como clave")
    if not re.search(r"MEDICINA", text, re.I):
        raise ValueError("La plantilla no se identifica como MEDICINA")
    versions = re.findall(r"VERSI[ÓO]N(?:\s+DE\s+EXAMEN)?\s*[:\-]?\s*(\d+)", text, re.I)
    if not versions or any(int(v) != 0 for v in versions):
        raise ValueError("La plantilla debe identificar exclusivamente la versión 0")
    answers: dict[int, int | None] = {}
    for line in text.splitlines():
        # Ignore metadata (dates, version, etc.); accept only complete numeric table rows.
        line = line.strip()
        if not re.fullmatch(rf"(?:\d{{1,3}}\s+{VALUE}\s*)+", line, re.I):
            continue
        for match in PAIR.finditer(line):
            num, value = int(match[1]), answer_value(match[2])
            if not 1 <= num <= expected:
                raise ValueError(f"Número fuera de rango en plantilla: {num}")
            if num in answers:
                raise ValueError(f"Número duplicado en plantilla: {num}")
            answers[num] = value
    missing = sorted(set(range(1, expected + 1)) - answers.keys())
    if missing:
        raise ValueError(f"Plantilla incompleta: faltan {missing}; ausente NO significa anulada")
    return answers


def pdf_table_text(path: Path) -> str:
    """Group words by visual rows; handles multi-column keys without pairing wrong columns."""
    pages = []
    with fitz.open(path) as doc:
        for page in doc:
            rows: list[tuple[float, list]] = []
            for word in sorted(page.get_text("words"), key=lambda w: (w[1], w[0])):
                y = (word[1] + word[3]) / 2
                found = next((row for row in reversed(rows) if abs(row[0] - y) <= 3), None)
                if found is None:
                    rows.append((y, [word]))
                else:
                    found[1].append(word)
            pages.append("\n".join(" ".join(w[4] for w in sorted(words, key=lambda w: w[0]))
                                   for _, words in rows))
    return "\n".join(pages)


def parse_answers(path: Path, *, expected: int = 210) -> dict[int, int | None]:
    return parse_answer_text(pdf_table_text(path), expected=expected)


def parse_official_rows(rows: list[dict], *, expected: int = 210) -> dict[int, int | None]:
    """Historical FSE table: explicit blank RC cell means annulled, absent cell is an error."""
    if not isinstance(rows, list) or not rows:
        raise ValueError("Tabla oficial vacía o con formato desconocido")
    key = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Fila oficial inválida")
        for column in range(5):
            nfield, rfield = f"V_{column}", f"RC_{column}"
            if nfield not in row or rfield not in row:
                raise ValueError(f"Falta celda oficial {nfield}/{rfield}")
            number = str(row[nfield]).strip()
            if not number:
                if str(row[rfield]).strip():
                    raise ValueError("Respuesta sin número de pregunta")
                continue
            if not number.isdigit() or not 1 <= int(number) <= expected:
                raise ValueError(f"Número oficial inválido: {number}")
            num = int(number)
            if num in key:
                raise ValueError(f"Pregunta duplicada en tabla oficial: {num}")
            value = str(row[rfield]).strip()
            key[num] = answer_value(value) if value else None
    if set(key) != set(range(1, expected + 1)):
        raise ValueError(f"Tabla oficial incompleta: faltan {sorted(set(range(1, expected + 1)) - key.keys())}")
    return key


def load_key(year: int, *, paths: Paths = Paths()) -> dict[int, int | None]:
    pdf = paths.raw(year) / "respuestas.pdf"
    if pdf.exists():
        text = pdf_table_text(pdf)
        years = re.findall(r"(?:MEDICINA|CONVOCATORIA|PRUEBAS\s+SELECTIVAS)\s*[:\-]?\s*(20\d{2})", text, re.I)
        if not years or any(int(y) != year - 1 for y in years):
            raise ValueError(f"La plantilla PDF no identifica la convocatoria {year - 1} (examen {year})")
        return parse_answer_text(text)
    data = paths.raw(year) / "respuestas.json"
    receipt = read_json(data.with_suffix(".json.source.json"))
    import hashlib
    from urllib.parse import parse_qs, urlparse
    url = urlparse(receipt.get("url", ""))
    query = parse_qs(url.query)
    if (url.scheme != "https" or url.netloc != "fse.sanidad.gob.es"
            or url.path != "/hera/api/datos/convocatoria/getHojaRespuestas"
            or query != {"titulacion": ["M"], "anyo": [str(year - 1)], "version": ["0"]}
            or receipt.get("definitive") is not True
            or receipt.get("sha256") != hashlib.sha256(data.read_bytes()).hexdigest()):
        raise ValueError("Tabla JSON sin procedencia oficial definitiva verificada para este año/versión")
    key = parse_official_rows(read_json(data))
    audit_path = paths.pipeline / "answer-audit.json"
    if audit_path.exists():
        audited = read_json(audit_path).get("years", {}).get(str(year))
        if audited and (audited["sha256"] != receipt["sha256"]
                        or audited["annulled"] != sorted(n for n, value in key.items() if value is None)):
            raise ValueError("La tabla oficial ha cambiado respecto al cotejo post-impugnaciones; revisar answer-audit.json")
    return key


def merge_answers(year: int, questions: list[dict], key: dict[int, int | None],
                  *, expected: int = 210) -> list[dict]:
    if len(questions) != expected or {q["num"] for q in questions} != set(range(1, expected + 1)):
        raise ValueError("Preguntas incompletas o duplicadas al unir la plantilla")
    if set(key) != set(range(1, expected + 1)):
        raise ValueError("Plantilla incompleta al unir respuestas")
    return [dict(q, id=f"{year}-{q['num']:03}", anio=year, correcta=key[q["num"]],
                 reserva=q["num"] > 200) for q in sorted(questions, key=lambda q: q["num"])]


def answers_year(year: int, *, paths: Paths = Paths()) -> list[dict]:
    key = load_key(year, paths=paths)
    questions = read_json(paths.work(year) / "preguntas-extraidas.json")
    result = merge_answers(year, questions, key)
    bibliography = paths.work(year) / "bibliografia.json"
    if bibliography.exists():
        # Optional manually checked official bibliography, never LLM-invented references.
        refs = read_json(bibliography)
        for q in result:
            if str(q["num"]) in refs:
                q["bibliografia"] = refs[str(q["num"])]
    write_json(paths.work(year) / "answers.json", {str(k): v for k, v in key.items()})
    write_json(paths.work(year) / "preguntas-clave.json", result)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027))
    args = parser.parse_args()
    try:
        result = answers_year(args.year)
        print(f"{args.year}: {len(result)} respuestas oficiales, {sum(q['correcta'] is None for q in result)} anuladas")
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
