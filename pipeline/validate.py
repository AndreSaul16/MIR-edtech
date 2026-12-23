"""Validate complete MIR years before publishing, with actionable Spanish errors."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
from pathlib import Path

from pydantic import ValidationError

from .common import Paths, cli_error, image_name, image_refs, read_json
from .models import Question


def load_taxonomy(path: Path) -> dict[str, list[str]]:
    taxonomy = read_json(path).get("asignaturas")
    if not isinstance(taxonomy, dict) or not taxonomy:
        raise ValueError("Taxonomía: falta asignaturas (objeto no vacío)")
    for subject, topics in taxonomy.items():
        if (not isinstance(subject, str) or not subject.strip() or not isinstance(topics, list)
                or not 5 <= len(topics) <= 15 or any(not isinstance(t, str) or not t.strip() for t in topics)
                or len(set(topics)) != len(topics)):
            raise ValueError(f"Taxonomía inválida: {subject!r}; requiere 5–15 temas únicos no vacíos")
    return taxonomy


def validate_content(questions: list, year: int, content_root: Path,
                     taxonomy: dict[str, list[str]], *, expected: int = 210,
                     allow_missing_images: bool = False) -> list[str]:
    errors = []
    if not isinstance(questions, list):
        return ["El documento debe ser una lista de preguntas"]
    if len(questions) != expected:
        errors.append(f"Se requieren exactamente {expected} preguntas; hay {len(questions)}")
    nums = [q.get("num") for q in questions if isinstance(q, dict) and type(q.get("num")) is int]
    missing = sorted(set(range(1, expected + 1)) - set(nums))
    duplicates = sorted({n for n in nums if nums.count(n) > 1})
    if missing:
        errors.append(f"Faltan números: {missing}")
    if duplicates:
        errors.append(f"Números duplicados: {duplicates}")
    for index, original in enumerate(questions):
        label = original.get("id", f"fila {index + 1}") if isinstance(original, dict) else f"fila {index + 1}"
        try:
            q = Question.model_validate(original)
        except ValidationError as exc:
            for error in exc.errors():
                errors.append(f"{label}: {'.'.join(map(str, error['loc']))}: {error['msg']}")
            continue
        if q.anio != year or q.id != f"{year}-{q.num:03}":
            errors.append(f"{label}: id/año no coincide con {year}-{q.num:03}")
        if q.reserva != (q.num > 200):
            errors.append(f"{label}: reserva debe ser {q.num > 200}")
        if original["asignatura"] not in taxonomy or original["tema"] not in taxonomy.get(original["asignatura"], []):
            errors.append(f"{label}: asignatura/tema fuera de taxonomía: {q.asignatura}/{q.tema}")
        for name in ("imagen", "bibliografia"):
            if name in original and original[name] is None:
                errors.append(f"{label}: {name} debe omitirse si no existe, no ser null")
        refs = image_refs(q.enunciado)
        if len(refs) > 1:
            errors.append(f"{label}: varias imágenes citadas requieren revisión: {refs}")
        pending = original.get("imagen_pendiente") is True
        if "imagen_pendiente" in original and not pending:
            errors.append(f"{label}: imagen_pendiente solo admite true; omitir si está resuelta")
        if pending:
            if not allow_missing_images:
                errors.append(f"{label}: imagen_pendiente requiere --allow-missing-images")
            if not refs or q.imagen:
                errors.append(f"{label}: imagen_pendiente requiere referencia y ausencia de imagen")
        if refs and not q.imagen and not (pending and allow_missing_images):
            errors.append(f"{label}: cita IMAGEN {refs} pero falta imagen")
        if q.imagen:
            relative = Path(q.imagen)
            root = content_root.resolve()
            path = (root / relative).resolve()
            if relative.is_absolute() or not path.is_relative_to(root) or relative.parts[0] != "img":
                errors.append(f"{label}: ruta de imagen insegura o fuera de img/: {q.imagen}")
            elif not path.is_file():
                errors.append(f"{label}: no existe {q.imagen}")
            if refs and q.imagen != image_name(year, refs[0]):
                errors.append(f"{label}: imagen debe apuntar a {image_name(year, refs[0])}")
            if not refs:
                errors.append(f"{label}: tiene imagen sin referencia IMAGEN n en el enunciado")
    return errors


def validate_file(path: Path, year: int, *, content_root: Path | None = None,
                  taxonomy_path: Path = Paths().content / "taxonomia.json",
                  allow_missing_images: bool = False) -> list[str]:
    return validate_content(read_json(path), year, content_root or path.parent, load_taxonomy(taxonomy_path),
                            allow_missing_images=allow_missing_images)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", help="Año (2022–2026) o ruta a preguntas-YYYY.json")
    parser.add_argument("--year", type=int)
    parser.add_argument("--allow-missing-images", action="store_true")
    parser.add_argument("--content-root", type=Path)
    parser.add_argument("--taxonomy", type=Path, default=Paths().content / "taxonomia.json")
    args = parser.parse_args()
    try:
        if args.input.isdigit():
            year = int(args.input)
            path = Paths().content / f"preguntas-{year}.json"
        else:
            path = Path(args.input)
            year = args.year or int(path.stem.split("-")[-1])
        errors = validate_file(path, year, content_root=args.content_root, taxonomy_path=args.taxonomy,
                               allow_missing_images=args.allow_missing_images)
        pending = [q["id"] for q in read_json(path) if isinstance(q, dict) and q.get("imagen_pendiente") is True]
        if pending:
            print(f"IMÁGENES PENDIENTES ({len(pending)}): {', '.join(pending)}")
        for error in errors:
            print(f"ERROR: {error}")
        print(f"{path}: {'NO VÁLIDO (' + str(len(errors)) + ' errores)' if errors else 'VÁLIDO (210 preguntas)'}")
        if errors:
            raise SystemExit(1)
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
