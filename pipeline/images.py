"""Render pages without filtering clinical images. Shared scheme: img/YYYY-imgN.webp."""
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
from PIL import Image

from .common import Paths, cli_error, image_name, image_refs, read_json, write_json

LABEL = re.compile(r"^[ \t]*IMAGEN\s*(?:N[.º°O]*\s*)?(\d+)[a-z]?[ \t]*(?:[.:\-].*)?$", re.I | re.M)


def render_images(pdf: Path, year: int, output: Path, *, overrides: dict | None = None) -> dict[int, str]:
    """Map label to whole page. Multiple labels share a page, preserving panel context."""
    mapping = {}
    overrides = overrides or {}
    with fitz.open(pdf) as doc:
        for index, page in enumerate(doc, 1):
            refs = sorted({int(m[1]) for m in LABEL.finditer(page.get_text())})
            if str(index) in overrides:
                refs = overrides[str(index)]
                if not isinstance(refs, list) or any(type(n) is not int or n < 1 for n in refs):
                    raise ValueError(f"Mapa manual de página {index}: usa una lista de números positivos")
            if not refs:
                continue  # Cover and blank pages are not image 1 by assumption.
            duplicate = set(refs) & mapping.keys()
            if duplicate:
                raise ValueError(f"Etiquetas IMAGEN duplicadas en varias páginas: {sorted(duplicate)}; "
                                 "corrige image-pages.json; no se sobrescriben imágenes")
            scale = 1600 / max(page.rect.width, page.rect.height)
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), colorspace=fitz.csRGB, alpha=False)
            image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            for ref in refs:
                name = image_name(year, ref)
                path = output / name
                path.parent.mkdir(parents=True, exist_ok=True)
                image.save(path, "WEBP", quality=80, method=6)
                mapping[ref] = name
    return mapping


def link_images(questions: list[dict], mapping: dict[int, str], *, allow_missing_images: bool = False) -> list[dict]:
    result = []
    for original in questions:
        q = dict(original)
        q.pop("imagen_pendiente", None)
        q.pop("imagen", None)
        refs = image_refs(q["enunciado"])
        explicit = q.get("imagen_ref")
        if explicit is not None and refs != [explicit]:
            raise ValueError(f"{q['num']}: imagen_ref no coincide con el enunciado")
        if len(refs) > 1:
            raise ValueError(f"{q['num']}: varias referencias de imagen; necesita composición/revisión manual")
        if refs:
            ref = refs[0]
            if ref not in mapping:
                if not allow_missing_images:
                    raise ValueError(f"{q['num']}: falta IMAGEN {ref} en el cuadernillo")
                q["imagen_pendiente"] = True
            else:
                q["imagen"] = mapping[ref]
        else:
            q.pop("imagen", None)
        result.append(q)
    return result


def images_year(year: int, *, paths: Paths = Paths(), allow_missing_images: bool = False) -> list[dict]:
    manual = paths.work(year) / "image-pages.json"
    overrides = read_json(manual) if manual.exists() else None
    config = paths.pipeline / "image-pages.json"
    pdf = paths.raw(year) / "imagenes.pdf"
    if overrides is None and config.exists() and pdf.exists():
        entry = read_json(config).get("years", {}).get(str(year))
        if entry:
            import hashlib
            if entry.get("sha256") != hashlib.sha256(pdf.read_bytes()).hexdigest():
                raise ValueError("El mapa revisado de imágenes no corresponde al SHA256 del PDF")
            overrides = entry["pages"]
    mapping = render_images(pdf, year, paths.stage(year), overrides=overrides) if pdf.exists() else {}
    if not pdf.exists() and not allow_missing_images:
        raise ValueError(f"Falta cuadernillo de imágenes: {pdf}")
    result = link_images(read_json(paths.work(year) / "preguntas-clave.json"), mapping,
                         allow_missing_images=allow_missing_images)
    write_json(paths.work(year) / "images.json", {str(k): v for k, v in mapping.items()})
    write_json(paths.work(year) / "preguntas-imagenes.json", result)
    pending = [q["id"] for q in result if q.get("imagen_pendiente")]
    write_json(paths.work(year) / "missing-images.json", {"year": year, "pending": pending})
    if pending:
        print(f"{year}: {len(pending)} preguntas con imagen_pendiente: {pending}")
    print(f"{year}: {len(mapping)} imágenes, {sum('imagen' in q for q in result)} preguntas con imagen")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027))
    parser.add_argument("--allow-missing-images", action="store_true")
    args = parser.parse_args()
    try:
        images_year(args.year, allow_missing_images=args.allow_missing_images)
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
