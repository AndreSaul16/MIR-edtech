"""Tag official questions using reviewed blocks and a closed subject/topic taxonomy."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import json
import random
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from .common import Paths, cli_error, fingerprint, public_question, read_json, write_json
from .llm import make_client, model_name, structured_call
from .validate import load_taxonomy
from .classify import KeywordClassifier


def load_blocks(year: int, paths: Paths, taxonomy: dict) -> dict[int, str]:
    blocks = read_json(paths.pipeline / "blocks.json")["years"].get(str(year), [])
    mapping = {}
    for block in blocks:
        start, end, subject = block.get("start"), block.get("end"), block.get("asignatura")
        if type(start) is not int or type(end) is not int or not 1 <= start <= end <= 210 or subject not in taxonomy:
            raise ValueError(f"Bloque inválido para {year}: {block}")
        for num in range(start, end + 1):
            if num in mapping:
                raise ValueError(f"Bloques solapados en pregunta {num}")
            mapping[num] = subject
    return mapping


def load_reviewed_tags(year: int, paths: Paths) -> dict[str, dict]:
    """Correcciones leídas pregunta a pregunta y versionadas en el repositorio (work/ no lo está)."""
    path = paths.pipeline / "overrides" / f"tags-{year}.json"
    return read_json(path) if path.exists() else {}


def tag_prompt(q: dict, taxonomy: dict, subject: str | None) -> tuple[str, dict]:
    choices = {subject: taxonomy[subject]} if subject else taxonomy
    schema = {"type": "object", "additionalProperties": False,
              "properties": {"asignatura": {"type": "string", "enum": list(choices)},
                             "tema": {"type": "string", "enum": sorted({t for ts in choices.values() for t in ts})}},
              "required": ["asignatura", "tema"]}
    prompt = ("Clasifica esta pregunta oficial MIR sin resolverla. Escoge literalmente una asignatura "
              "y un tema de SU lista cerrada. El bloque revisado fija la asignatura si solo hay una. "
              "No inventes etiquetas.\nTAXONOMÍA:\n" + json.dumps(choices, ensure_ascii=False) +
              "\nPREGUNTA:\n" + json.dumps(q, ensure_ascii=False))
    return prompt, schema


def tag_year(year: int, *, paths: Paths = Paths(), client: Any = None,
             concurrency: int = 3, no_llm: bool = False) -> list[dict]:
    if concurrency < 1:
        raise ValueError("La concurrencia debe ser >= 1")
    questions = read_json(paths.work(year) / "preguntas-imagenes.json")
    taxonomy = load_taxonomy(paths.content / "taxonomia.json")
    blocks = load_blocks(year, paths, taxonomy)
    manual_path = paths.work(year) / "tags.json"
    reviewed = load_reviewed_tags(year, paths)
    manual = {**reviewed, **(read_json(manual_path) if manual_path.exists() else {})}
    keywords_path = paths.pipeline / "keywords.json"
    classifier = KeywordClassifier(taxonomy, read_json(keywords_path) if keywords_path.exists() else {})
    audit = {}
    model = model_name()
    # Initialize only if needed; mocked clients work without a real API key.
    client_lock = __import__("threading").Lock()
    def one(q: dict) -> dict:
        nonlocal client
        prompt, schema = tag_prompt(q, taxonomy, blocks.get(q["num"]))
        key = fingerprint("tag-v1", prompt, schema, model)
        cache = paths.work(year) / "tag" / f"{q['num']:03}-{key}.json"
        if str(q["num"]) in manual:
            tag = manual[str(q["num"])]
            details = {"method": "manual", "confidence": 1.0, "needs_review": False}
        elif no_llm:
            tag = classifier.classify(q, blocks.get(q["num"]))
            details = {k: v for k, v in tag.items() if k not in ("asignatura", "tema")}
        elif cache.exists():
            tag = read_json(cache)
            details = {"method": "llm-cache", "confidence": None, "needs_review": True}
        else:
            with client_lock:
                client = client or make_client()
            tag = structured_call(client, prompt=prompt, schema=schema, stage="tag", item=q["id"],
                                  model=model, log_path=paths.pipeline / "work" / "costs.jsonl")
            details = {"method": "llm", "confidence": None, "needs_review": True}
        # Los bloques son rangos inferidos: una corrección revisada puede contradecirlos; la taxonomía, nunca.
        block = None if tag == reviewed.get(str(q["num"])) else blocks.get(q["num"])
        if (tag.get("asignatura") not in taxonomy
                or tag.get("tema") not in taxonomy.get(tag.get("asignatura"), [])
                or (block and tag.get("asignatura") != block)):
            raise ValueError(f"{q['id']}: clasificación fuera de taxonomía o bloque")
        if not no_llm:
            write_json(cache, tag)
        audit[str(q["num"])] = dict(asignatura=tag["asignatura"], tema=tag["tema"], **details)
        return dict(public_question(q), asignatura=tag["asignatura"], tema=tag["tema"])
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        result = list(pool.map(one, questions))
    result.sort(key=lambda q: q["num"])
    write_json(paths.stage(year) / f"preguntas-{year}.json", result)
    write_json(paths.work(year) / "tag-report.json", {"year": year, "confidence_note":
               "Heurística 0..1, no probabilidad calibrada; bloques inferidos 0.9, manual 1.0. Revisar zonas mixtas.",
               "questions": {str(q['num']): audit[str(q['num'])] for q in result}})
    sample = random.Random(year).sample(result, min(20, len(result)))
    lines = [f"# Revisión de clasificación MIR {year}", "", "Muestra de 20 preguntas; semilla = año.", ""]
    for q in sorted(sample, key=lambda q: q["num"]):
        evidence = audit[str(q["num"])]
        lines.extend([f"## {q['id']} — {q['asignatura']} / {q['tema']}", "",
                      f"Método: {evidence['method']}; confianza heurística: {evidence['confidence']}. Revisar asignatura y tema.",
                      "", q["enunciado"], ""])
        lines.extend([f"{i}. {option}" for i, option in enumerate(q["opciones"], 1)])
        lines.extend(["", f"Plantilla: {q['correcta'] if q['correcta'] is not None else 'anulada'}", "", "- [ ] Revisada", ""])
    (paths.work(year) / "revisar.md").write_text("\n".join(lines), encoding="utf-8")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027))
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--no-llm", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    try:
        if args.dry_run:
            paths = Paths()
            q = read_json(paths.work(args.year) / "preguntas-imagenes.json")[0]
            taxonomy = load_taxonomy(paths.content / "taxonomia.json")
            print(tag_prompt(q, taxonomy, load_blocks(args.year, paths, taxonomy).get(q["num"]))[0])
        else:
            result = tag_year(args.year, concurrency=args.concurrency, no_llm=args.no_llm)
            print(f"{args.year}: {len(result)} clasificadas; muestra en work/{args.year}/revisar.md")
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
