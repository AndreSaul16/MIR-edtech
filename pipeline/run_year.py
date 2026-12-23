"""download → extract → answers → images → tag → validate → publish."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import shutil
from pathlib import Path

from .answers import answers_year, load_key
from .bibliography import bibliography_year
from .common import Paths, cli_error, read_json, write_json
from .download import download_year
from .explain import explain_year
from .extract import extract_year
from .images import images_year
from .tag import tag_year
from .validate import validate_file


def publish_year(year: int, *, paths: Paths = Paths(), with_explanations: bool = False,
                 allow_missing_images: bool = False) -> None:
    stage = paths.stage(year)
    questions_path = stage / f"preguntas-{year}.json"
    errors = validate_file(questions_path, year, content_root=stage,
                           taxonomy_path=paths.content / "taxonomia.json",
                           allow_missing_images=allow_missing_images)
    if errors:
        raise ValueError("Publicación bloqueada:\n" + "\n".join(errors))
    questions = read_json(questions_path)
    # Also enforce the raw key at publication, so manual edits cannot change the official answer.
    key = load_key(year, paths=paths)
    if any(q["correcta"] != key[q["num"]] for q in questions):
        raise ValueError("La publicación no coincide con la plantilla definitiva original")
    explanation_path = stage / f"explicaciones-{year}.json"
    if with_explanations:
        from .explain import validate_explanation
        explanations = read_json(explanation_path)
        by_id = {q["id"]: q for q in questions}
        if len(explanations) != 210 or {e["id"] for e in explanations} != set(by_id):
            raise ValueError("Explicaciones incompletas o duplicadas; no se publica")
        for explanation in explanations:
            validate_explanation(explanation, by_id[explanation["id"]])
    paths.content.mkdir(parents=True, exist_ok=True)
    for name in sorted({q["imagen"] for q in questions if q.get("imagen")}):
        destination = paths.content / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary = destination.with_suffix(".webp.part")
        shutil.copyfile(stage / name, temporary)
        temporary.replace(destination)
    if with_explanations:
        write_json(paths.content / explanation_path.name, read_json(explanation_path))
    # Publish the question index only once all dependencies are present.
    write_json(paths.content / questions_path.name, questions)
    write_json(paths.work(year) / "publish-report.json",
               {"year": year, "questions": len(questions), "with_explanations": with_explanations,
                "destination": str(paths.content), "allow_missing_images": allow_missing_images,
                "pending_images": [q["id"] for q in questions if q.get("imagen_pendiente")]})
    print(f"{year}: publicado en {paths.content}")


def run_year(year: int, *, paths: Paths = Paths(), allow_llm: bool = False,
             skip_download: bool = False, concurrency: int = 3,
             with_explanations: bool = False, publish: bool = True,
             allow_missing_images: bool = False) -> None:
    if with_explanations and not allow_llm:
        raise ValueError("--with-explanations requiere --allow-llm")
    if not skip_download:
        results = download_year(year, paths=paths)
        available = {r["file"] for r in results if r["status"] in ("downloaded", "cached")}
        required = {"examen.pdf"} if allow_missing_images else {"examen.pdf", "imagenes.pdf"}
        if not required <= available or not {"respuestas.pdf", "respuestas.json"} & available:
            raise ValueError("Faltan fuentes oficiales; revisa el informe de descarga")
    extract_year(year, paths=paths, regex_only=not allow_llm)
    if year == 2026 and (paths.pipeline / 'sources.json').exists():
        bibliography_year(year, paths=paths)
    answers_year(year, paths=paths)
    images_year(year, paths=paths, allow_missing_images=allow_missing_images)
    tag_year(year, paths=paths, no_llm=not allow_llm, concurrency=concurrency)
    questions_path = paths.stage(year) / f"preguntas-{year}.json"
    errors = validate_file(questions_path, year, content_root=paths.stage(year),
                           taxonomy_path=paths.content / "taxonomia.json",
                           allow_missing_images=allow_missing_images)
    if errors:
        raise ValueError("Validación fallida:\n" + "\n".join(errors))
    if with_explanations:
        explain_year(year, paths=paths, concurrency=concurrency, input_path=questions_path,
                     content_root=paths.stage(year),
                     output_path=paths.stage(year) / f"explicaciones-{year}.json")
    if publish:
        publish_year(year, paths=paths, with_explanations=with_explanations,
                     allow_missing_images=allow_missing_images)
    else:
        print(f"{year}: preparado y validado en {paths.stage(year)}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027))
    parser.add_argument("--allow-llm", action="store_true", help="Permite llamadas de pago; desactivado por defecto")
    parser.add_argument("--skip-download", action="store_true")
    parser.add_argument("--allow-missing-images", action="store_true")
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--with-explanations", action="store_true")
    parser.add_argument("--no-publish", action="store_true", help="Solo escribe en pipeline/work; no publica content")
    args = parser.parse_args()
    try:
        run_year(args.year, allow_llm=args.allow_llm, skip_download=args.skip_download,
                 concurrency=args.concurrency, with_explanations=args.with_explanations,
                 publish=not args.no_publish, allow_missing_images=args.allow_missing_images)
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
