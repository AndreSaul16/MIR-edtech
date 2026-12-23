"""Give each question its own image, not the whole sheet. Shared scheme: img/recortes/ID[-a].webp."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import hashlib
import io
import math
import string
from pathlib import Path

import pymupdf as fitz
from PIL import Image, ImageChops

from .common import Paths, cli_error, image_name, image_refs, read_json, write_json
from .images import LABEL

YEARS = (2022, 2023, 2024, 2026)  # The 2025 booklet never downloaded: see README.md.
MAX_SIDE = 1600
MAX_BYTES = 120_000
QUALITIES = (88, 86, 84, 82, 80)  # The last one is the floor: legibility wins over weight.
MIN_SOURCE = 150  # Smaller embedded images are fragments of the raster text on the cover.
WHITE = 245
MARGIN = 12
EDGE = 3  # Look a bit inside the border: scaled photos have a blurred, nearly white outline.

# The booklet lays these labels' image on its side to fill the page. The raster itself is upright.
SIDEWAYS = {2022: {25}}

# In 2026 every embedded image is a 1280x720 slide with its label inside the raster, so each box was
# read by eye: (label, xref, (left, top, right, bottom)) in slide pixels, loose on purpose because
# trim_white() closes it. Valid only for the PDF whose SHA256 is in image-pages.json.
# xref 41 says "Imagen 12" in the raster, but the PDF covers it with the text "Imagen 11".
BOXES = {
    2026: [
        ("1", 8, (320, 110, 920, 660)),
        ("2", 9, (320, 110, 920, 660)),
        ("3", 13, (255, 160, 980, 705)),
        ("4", 14, (400, 45, 910, 710)),
        ("5a", 20, (30, 225, 660, 685)),
        ("5b", 20, (800, 190, 1110, 700)),
        ("6", 21, (300, 150, 1030, 700)),
        ("7", 25, (300, 160, 900, 610)),
        ("8", 26, (210, 160, 1000, 685)),
        ("9", 36, (380, 80, 850, 670)),
        ("10a", 37, (25, 270, 620, 590)),
        ("10b", 37, (640, 225, 1210, 635)),
        ("11", 41, (190, 145, 1080, 610)),
        ("12a", 42, (30, 215, 610, 665)),
        ("12b", 42, (645, 215, 1260, 620)),
        ("13", 53, (250, 140, 910, 660)),
        ("14", 54, (235, 180, 945, 640)),
        ("15", 58, (335, 138, 845, 680)),
        ("16", 59, (395, 170, 820, 710)),
        ("17", 61, (225, 175, 945, 700)),
        ("18", 62, (200, 175, 1010, 715)),
        ("19", 50, (200, 170, 1095, 680)),
        ("20", 51, (230, 125, 1010, 710)),
        ("21", 45, (295, 165, 1075, 670)),
        ("22", 46, (145, 145, 1090, 650)),
        ("23", 33, (370, 110, 980, 715)),
        ("24", 34, (355, 160, 1090, 710)),
        ("25", 29, (195, 215, 1060, 430)),
    ],
}


def embedded_images(page: fitz.Page) -> list[dict]:
    return [info for info in page.get_image_info(xrefs=True)
            if min(info["width"], info["height"]) >= MIN_SOURCE]


def pair_labels(page: fitz.Page) -> dict[int, dict]:
    """Pair each text label with the image right below it. Any doubt is an error, never a guess."""
    labels = []
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            match = LABEL.match("".join(span["text"] for span in line["spans"]))
            if match:
                labels.append((int(match[1]), fitz.Rect(line["bbox"])))
    pairs = {}
    for info in embedded_images(page):
        box = fitz.Rect(info["bbox"])
        above = [(rect.y1, ref) for ref, rect in labels
                 if box.x0 <= (rect.x0 + rect.x1) / 2 <= box.x1 and rect.y1 <= box.y0]
        ref = max(above)[1] if above else None
        if ref is None or ref in pairs:
            raise ValueError(f"Página {page.number + 1}: imagen {info['xref']} sin rótulo propio")
        pairs[ref] = info
    if sorted(pairs) != sorted(ref for ref, _ in labels):
        raise ValueError(f"Página {page.number + 1}: rótulos e imágenes no casan uno a uno")
    return pairs


def load_image(doc: fitz.Document, xref: int) -> Image.Image:
    """Original pixels, not a rendering of the page. Transparent areas are white, as printed."""
    source = doc.extract_image(xref)
    image = Image.open(io.BytesIO(source["image"])).convert("RGB")
    if source["smask"]:
        mask = Image.open(io.BytesIO(doc.extract_image(source["smask"])["image"])).convert("L")
        paper = Image.new("RGB", image.size, "white")
        paper.paste(image, mask=mask)
        return paper
    return image


def as_printed(image: Image.Image, transform: tuple) -> Image.Image:
    """Six rasters are stored squeezed and the booklet restores their shape (round aorta, trachea...)."""
    a, b, c, d, _, _ = transform
    ratio = (math.hypot(a, b) / image.width) / (math.hypot(c, d) / image.height)
    if abs(ratio - 1) < 0.01:
        return image
    size = (round(image.width * max(ratio, 1)), round(image.height * max(1 / ratio, 1)))
    return image.resize(size, Image.Resampling.LANCZOS)


def trim_white(image: Image.Image) -> Image.Image:
    """Drop blank borders only: a row or column goes if every pixel in it is white."""
    red, green, blue = image.split()
    darkest = ImageChops.darker(ImageChops.darker(red, green), blue)
    ink = darkest.point(lambda value: 255 if value < WHITE else 0)
    box = ink.getbbox()
    if box is None:
        raise ValueError("Recorte en blanco")
    left, top, right, bottom = box
    x0, y0, x1, y1 = left + EDGE, top + EDGE, right - EDGE, bottom - EDGE
    edges = [ink.crop((x0, y0, x1, y0 + 1)), ink.crop((x0, y1 - 1, x1, y1)),
             ink.crop((x0, y0, x0 + 1, y1)), ink.crop((x1 - 1, y0, x1, y1))]
    inked = sum(edge.histogram()[255] for edge in edges)
    if inked * 2 < sum(edge.width * edge.height for edge in edges):  # Line art needs some air.
        left, top = max(0, left - MARGIN), max(0, top - MARGIN)
        right, bottom = min(image.width, right + MARGIN), min(image.height, bottom + MARGIN)
    return image.crop((left, top, right, bottom))


def encode(image: Image.Image) -> bytes:
    image = image.copy()
    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)  # Never enlarges.
    for quality in QUALITIES:
        stream = io.BytesIO()
        image.save(stream, "WEBP", quality=quality, method=6)
        if stream.tell() <= MAX_BYTES:
            break
    return stream.getvalue()


def check_boxes(doc: fitz.Document, pdf: Path, entry: dict, boxes: list[tuple]) -> None:
    """Boxes typed by hand only hold for the reviewed PDF and for the page the label is on."""
    if entry.get("sha256") != hashlib.sha256(pdf.read_bytes()).hexdigest():
        raise ValueError("Las cajas a mano no corresponden al SHA256 del PDF")
    pages = {info["xref"]: str(page.number + 1) for page in doc for info in embedded_images(page)}
    for label, xref, _ in boxes:
        if int(label.rstrip(string.ascii_lowercase)) not in entry["pages"].get(pages.get(xref), []):
            raise ValueError(f"IMAGEN {label}: no está en la página que dice image-pages.json")


def crop_images(pdf: Path, year: int, *, entry: dict | None = None,
                boxes: list[tuple] | None = None) -> dict[int, list[Image.Image]]:
    """Map each image number to its crops, in label order (5a before 5b)."""
    crops: dict[int, list[Image.Image]] = {}
    with fitz.open(pdf) as doc:
        if boxes:
            check_boxes(doc, pdf, entry or {}, boxes)
            for label, xref, box in sorted(boxes, key=lambda item: item[0]):
                ref = int(label.rstrip(string.ascii_lowercase))
                crops.setdefault(ref, []).append(trim_white(load_image(doc, xref).crop(box)))
            return crops
        for page in doc:
            if not LABEL.search(page.get_text()):
                continue  # Cover and blank pages.
            for ref, info in pair_labels(page).items():
                a, b, c, d, _, _ = info["transform"]
                if not (a > 0 and d > 0 and b == c == 0) and ref not in SIDEWAYS.get(year, ()):
                    raise ValueError(f"IMAGEN {ref}: girada en la página; revisa su orientación")
                if ref in crops:
                    raise ValueError(f"IMAGEN {ref}: rótulo repetido en varias páginas")
                image = as_printed(load_image(doc, info["xref"]), info["transform"])
                crops[ref] = [trim_white(image)]
    return crops


def recortes_year(year: int, *, paths: Paths = Paths(), raw: Path | None = None) -> dict[str, list[str]]:
    pdf = (raw / str(year) if raw else paths.raw(year)) / "imagenes.pdf"
    config = paths.pipeline / "image-pages.json"
    entry = read_json(config)["years"].get(str(year)) if config.exists() else None
    crops = crop_images(pdf, year, entry=entry, boxes=BOXES.get(year))
    folder = paths.content / "img" / "recortes"
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob(f"{year}-*.webp"):
        old.unlink()
    result = {}
    for q in read_json(paths.content / f"preguntas-{year}.json"):
        if "imagen" not in q:
            continue
        refs = image_refs(q["enunciado"])
        if len(refs) != 1 or q["imagen"] != image_name(year, refs[0]):
            raise ValueError(f"{q['id']}: el enunciado y su lámina citan imágenes distintas")
        images = crops.get(refs[0], [])
        if not images:
            raise ValueError(f"{q['id']}: falta el recorte de IMAGEN {refs[0]}")
        suffixes = [f"-{letter}" for letter in string.ascii_lowercase] if len(images) > 1 else [""]
        result[q["id"]] = []
        for suffix, image in zip(suffixes, images):
            name = f"{q['id']}{suffix}.webp"
            (folder / name).write_bytes(encode(image))
            result[q["id"]].append(f"/content/img/recortes/{name}")
    print(f"{year}: {len(result)} preguntas, {sum(map(len, result.values()))} recortes")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("years", type=int, nargs="*", default=list(YEARS),
                        help="años a recortar (por defecto, todos los que tienen cuadernillo)")
    parser.add_argument("--raw", type=Path, help="carpeta con YYYY/imagenes.pdf (por defecto, pipeline/raw)")
    args = parser.parse_args()
    paths = Paths()
    index = paths.content / "recortes.json"
    try:
        result = read_json(index) if index.exists() else {}
        for year in args.years:  # One PDF at a time: they are heavy.
            result = {key: value for key, value in result.items() if not key.startswith(f"{year}-")}
            result |= recortes_year(year, paths=paths, raw=args.raw)
        write_json(index, dict(sorted(result.items())))
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
