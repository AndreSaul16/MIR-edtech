"""Generate, verify and resume explanations. --dry-run never initializes the paid client."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import json
import re
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable

import jsonschema

from .answers import load_key
from .common import BASE, Paths, YEARS, cli_error, fingerprint, read_json, write_json
from .llm import make_client, model_name, structured_call
from .verify import VERIFY_INSTRUCTION, verify_explanation, verify_model

SCHEMA = read_json(BASE / "schemas" / "explicacion.schema.json")
PROMPT = (BASE / "prompts" / "explicacion.md").read_text(encoding="utf-8")


def official_clue(q: dict) -> str:
    if q["correcta"] is None:
        return "Pregunta anulada según la plantilla definitiva."
    return f"La correcta es la {q['correcta']} según la plantilla definitiva."


def build_prompt(q: dict, feedback: str = "") -> str:
    rule = (official_clue(q) + " Explícala; no la discutas." if q["correcta"] is not None
            else "Pregunta anulada según la plantilla definitiva. No elijas una respuesta.")
    payload = dict(q, clave_literal=official_clue(q))
    # Substitute the template once; document text containing {{...}} remains literal data.
    values = {"KEY_RULE": rule, "QUESTION": json.dumps(payload, ensure_ascii=False, indent=2),
              "FEEDBACK": "Corrige este fallo de la revisión anterior: " + feedback if feedback else ""}
    return re.sub(r"\{\{(KEY_RULE|QUESTION|FEEDBACK)\}\}", lambda m: values[m[1]], PROMPT)


def word_count(explanation: dict) -> int:
    prose = [explanation["clave"], explanation["por_que_correcta"], *explanation["por_que_no"].values(),
             explanation["perla"], *explanation["que_mirar"], explanation["posible_desactualizada"]["motivo"]]
    return sum(len(s.split()) for s in prose)


def validate_explanation(explanation: dict, question: dict) -> None:
    jsonschema.Draft202012Validator(SCHEMA).validate(explanation)
    if explanation["id"] != question["id"] or explanation["clave"] != official_clue(question):
        raise ValueError("id/clave deben coincidir literalmente con la plantilla definitiva")
    expected_distractors = {str(i) for i in range(1, 5) if i != question["correcta"]} if question["correcta"] is not None else set()
    if set(explanation["por_que_no"]) != expected_distractors:
        raise ValueError("por_que_no debe explicar todos y solo los distractores; anulada = {}")
    if not question.get("imagen") and explanation["que_mirar"]:
        raise ValueError("que_mirar solo se permite con imagen")
    if question.get("imagen") and not explanation["que_mirar"]:
        raise ValueError("Faltan detalles que_mirar para la imagen")
    visual = explanation["visual"]
    if (visual["tipo"] == "ninguno") != (not visual["contenido"].strip()):
        raise ValueError("visual ninguno requiere contenido vacío; mermaid/tabla requiere contenido")
    warning = explanation["posible_desactualizada"]
    if warning["marca"] and not warning["motivo"].strip():
        raise ValueError("La marca de desactualización requiere motivo")
    if word_count(explanation) > 150:
        raise ValueError(f"Explicación demasiado larga: {word_count(explanation)} palabras (máximo 150)")


def question_image(q: dict, content_root: Path) -> Path | None:
    if not q.get("imagen"):
        return None
    root = content_root.resolve()
    path = (root / q["imagen"]).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError(f"{q['id']}: imagen ausente o fuera de content: {q['imagen']}")
    return path


def explain_question(q: dict, *, client: Any = None, paths: Paths = Paths(),
                     content_root: Path | None = None, client_factory: Callable | None = None) -> dict:
    image = question_image(q, content_root or paths.content)
    image_digest = fingerprint(image.read_bytes().hex()) if image else None
    key = fingerprint("explain-v1", q, SCHEMA, PROMPT, VERIFY_INSTRUCTION,
                      model_name(), verify_model(), image_digest)
    directory = paths.work(q["anio"]) / "explain" / f"{q['num']:03}-{key}"
    accepted = directory / "accepted.json"
    if accepted.exists():
        cached = read_json(accepted)
        validate_explanation(cached, q)
        return cached
    feedback = ""
    # Three attempts total: the initial generation and up to two regenerations.
    for attempt in range(1, 4):
        path = directory / f"attempt-{attempt}.json"
        record = read_json(path) if path.exists() else None
        if record and record.get("status") == "rejected":
            feedback = record["motivo"]
            continue
        if record is None:
            client = client or (client_factory() if client_factory else make_client())
            try:
                explanation = structured_call(client, prompt=build_prompt(q, feedback), schema=SCHEMA,
                                              stage="explain", item=q["id"], image=image,
                                              log_path=paths.pipeline / "work" / "costs.jsonl")
            except (ValueError, jsonschema.ValidationError) as exc:
                feedback = str(exc)
                write_json(path, {"status": "rejected", "motivo": feedback})
                continue
            record = {"status": "generated", "explicacion": explanation}
            write_json(path, record)
        explanation = record["explicacion"]
        try:
            validate_explanation(explanation, q)
        except (ValueError, jsonschema.ValidationError) as exc:
            feedback = str(exc)
            write_json(path, dict(record, status="rejected", motivo=feedback))
            continue
        # Persist generated content before verification: a network failure only repeats verification.
        verdict = record.get("verification")
        if verdict is None:
            client = client or (client_factory() if client_factory else make_client())
            verdict = verify_explanation(q, explanation, client=client, image=image, paths=paths)
            record["verification"] = verdict
            write_json(path, record)
        if verdict["ok"]:
            write_json(accepted, explanation)
            return explanation
        feedback = verdict["motivo"] or "El verificador no confirma la coherencia con la clave"
        write_json(path, dict(record, status="rejected", motivo=feedback))
    raise ValueError(f"{q['id']}: rechazada tras 3 generaciones: {feedback}; revisa {directory}")


def explain_year(year: int, *, paths: Paths = Paths(), client: Any = None,
                 concurrency: int = 3, dry_run: bool = False, num: int | None = None,
                 input_path: Path | None = None, output_path: Path | None = None,
                 content_root: Path | None = None) -> list[dict]:
    if concurrency < 1:
        raise ValueError("La concurrencia debe ser >= 1")
    questions = read_json(input_path or paths.content / f"preguntas-{year}.json")
    # Re-read authoritative raw key. A corrupted client/content correct answer cannot become authority.
    key = load_key(year, paths=paths)
    for q in questions:
        if (type(q["num"]) is not int or q["num"] not in key
                or q["anio"] != year or q["id"] != f"{year}-{q['num']:03}"
                or (q["correcta"] is not None and type(q["correcta"]) is not int)
                or q["correcta"] != key[q["num"]]):
            raise ValueError(f"{q.get('id')}: el contenido no coincide con la plantilla definitiva original")
    selected = [q for q in questions if num is None or q["num"] == num]
    if not selected:
        raise ValueError("No se encontró la pregunta solicitada")
    if dry_run:
        q = selected[0]
        print(build_prompt(q))
        image = question_image(q, content_root or paths.content)
        print(f"\nIMAGEN ADJUNTA: {image if image else '(sin imagen)'}")
        print(f"MODELO: {model_name()}; VERIFICADOR: {verify_model()}; ninguna llamada API")
        return []
    lock = threading.Lock()
    def get_client():
        nonlocal client
        with lock:
            client = client or make_client()
        return client
    def one(q: dict) -> dict:
        return explain_question(q, client=client, paths=paths, content_root=content_root,
                                client_factory=get_client)
    results, errors = [], []
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        futures = {pool.submit(one, q): q for q in selected}
        for future in as_completed(futures):
            q = futures[future]
            try:
                results.append(future.result())
                print(f"{q['id']}: explicación verificada", flush=True)
            except Exception as exc:
                errors.append(f"{q['id']}: {exc}")
    if errors:
        write_json(paths.work(year) / "explain-errors.json", errors)
        raise ValueError("No se publica el año incompleto:\n" + "\n".join(errors))
    results.sort(key=lambda e: e["id"])
    (paths.work(year) / "explain-errors.json").unlink(missing_ok=True)
    target = output_path or paths.content / f"explicaciones-{year}.json"
    if num is not None:
        # A single-question run cannot overwrite the full annual dataset.
        write_json(paths.work(year) / f"explicacion-{num:03}.json", results[0])
    else:
        if len(results) != 210 or len({e["id"] for e in results}) != 210:
            raise ValueError("Solo se publican años completos de 210 explicaciones verificadas")
        write_json(target, results)
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027), nargs="?")
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--dry-run", action="store_true", help="Imprime una pregunta; cero llamadas API")
    parser.add_argument("--num", type=int)
    parser.add_argument("--input", type=Path, help="Archivo de preguntas alternativo, por ejemplo en work/YYYY/")
    parser.add_argument("--content-root", type=Path, help="Raíz de las imágenes para un archivo en preparación")
    args = parser.parse_args()
    try:
        for year in ([args.year] if args.year else YEARS):
            explain_year(year, concurrency=args.concurrency, dry_run=args.dry_run, num=args.num,
                         input_path=args.input, content_root=args.content_root)
            if args.dry_run:
                break
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
