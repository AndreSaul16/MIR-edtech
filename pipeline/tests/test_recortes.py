import hashlib
import io
import re

import pymupdf as fitz
import pytest
from PIL import Image, ImageDraw

from pipeline.common import BASE, read_json, write_json
from pipeline.recortes import MAX_SIDE, YEARS, crop_images, encode, recortes_year, trim_white

RED, BLUE, GREEN = (200, 0, 0), (0, 0, 200), (0, 120, 0)
CONTENT = BASE.parent / "content"


def png(color, size=(300, 200)):
    stream = io.BytesIO()
    Image.new("RGB", size, color).save(stream, "PNG")
    return stream.getvalue()


def make_pdf(path, items):
    """items: (text or None, x, y, color, rect size, raster size, rotation)."""
    doc = fitz.open()
    page = doc.new_page(width=1190, height=842)
    for text, x, y, color, (width, height), size, rotate in items:
        if text:
            page.insert_text((x + 60, y - 10), text)
        page.insert_image(fitz.Rect(x, y, x + width, y + height), stream=png(color, size), rotate=rotate,
                          keep_proportion=False)
    path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(path)
    doc.close()


def item(text, x, y, color, shown=(300, 200), size=(300, 200), rotate=0):
    return text, x, y, color, shown, size, rotate


def center(image):
    return image.getpixel((image.width // 2, image.height // 2))


def test_each_question_gets_the_image_under_its_own_label(tmp_path):
    pdf = tmp_path / "imagenes.pdf"
    # Same order as the printed sheets: the numbers do not follow the drawing order.
    make_pdf(pdf, [item("IMAGEN 23", 50, 100, RED), item("Imagen 1", 650, 100, BLUE),
                   item("Imagen 24", 50, 450, GREEN)])
    crops = crop_images(pdf, 2022)
    assert {ref: center(images[0]) for ref, images in crops.items()} == {23: RED, 1: BLUE, 24: GREEN}


@pytest.mark.parametrize("items", [
    [item("IMAGEN 1", 50, 100, RED), item(None, 50, 450, BLUE)],
    [item("IMAGEN 1", 50, 100, RED), item(None, 650, 100, BLUE)],
])
def test_image_without_its_own_label_is_an_error(tmp_path, items):
    make_pdf(tmp_path / "imagenes.pdf", items)
    with pytest.raises(ValueError, match="sin rótulo propio"):
        crop_images(tmp_path / "imagenes.pdf", 2022)


def test_sideways_image_needs_review_and_printed_shape_is_kept(tmp_path):
    pdf = tmp_path / "imagenes.pdf"
    make_pdf(pdf, [item("IMAGEN 25", 50, 100, RED, shown=(200, 300), rotate=90)])
    with pytest.raises(ValueError, match="girada"):
        crop_images(pdf, 2023)
    assert crop_images(pdf, 2022)[25][0].size == (300, 200)  # Upright, not as laid on the page.
    make_pdf(pdf, [item("IMAGEN 11", 50, 100, RED, shown=(400, 200), size=(200, 200))])
    assert crop_images(pdf, 2024)[11][0].size == (400, 200)


def test_manual_boxes_split_panels_and_are_tied_to_the_pdf(tmp_path):
    pdf = tmp_path / "imagenes.pdf"
    make_pdf(pdf, [item(None, 50, 100, RED)])
    with fitz.open(pdf) as doc:
        xref = doc[0].get_image_info(xrefs=True)[0]["xref"]
    boxes = [("5b", xref, (150, 0, 300, 100)), ("5a", xref, (0, 0, 150, 200))]
    entry = {"sha256": hashlib.sha256(pdf.read_bytes()).hexdigest(), "pages": {"1": [5]}}
    crops = crop_images(pdf, 2026, entry=entry, boxes=boxes)
    assert [image.size for image in crops[5]] == [(150, 200), (150, 100)]
    with pytest.raises(ValueError, match="SHA256"):
        crop_images(pdf, 2026, entry=dict(entry, sha256="0"), boxes=boxes)
    with pytest.raises(ValueError, match="IMAGEN 5b"):
        crop_images(pdf, 2026, entry=dict(entry, pages={"1": [6]}), boxes=boxes)


def test_trim_keeps_every_mark_and_encode_never_enlarges():
    sheet = Image.new("RGB", (400, 300), "white")
    ImageDraw.Draw(sheet).rectangle((100, 80, 299, 219), fill=RED)
    assert trim_white(sheet).size == (200, 140)
    sheet.putpixel((20, 10), (0, 0, 0))  # A lone mark far from the photo.
    box = trim_white(sheet)
    assert (0, 0, 0) in [color for _, color in box.getcolors(maxcolors=box.width * box.height)]
    with pytest.raises(ValueError, match="blanco"):
        trim_white(Image.new("RGB", (50, 50), "white"))
    for size, expected in (((300, 200), (300, 200)), ((3200, 1600), (1600, 800))):
        with Image.open(io.BytesIO(encode(Image.new("RGB", size, BLUE)))) as image:
            assert image.format == "WEBP" and image.size == expected


def test_year_writes_files_named_after_the_question(paths, question):
    make_pdf(paths.raw(2022) / "imagenes.pdf", [item("IMAGEN 7", 50, 100, RED)])
    q = dict(question, id="2022-007", enunciado="Pregunta asociada a la imagen 7.", imagen="img/2022-img7.webp")
    write_json(paths.content / "preguntas-2022.json", [q])
    assert recortes_year(2022, paths=paths) == {"2022-007": ["/content/img/recortes/2022-007.webp"]}
    assert (paths.content / "img/recortes/2022-007.webp").exists()
    write_json(paths.content / "preguntas-2022.json", [dict(q, imagen="img/2022-img8.webp")])
    with pytest.raises(ValueError, match="imágenes distintas"):
        recortes_year(2022, paths=paths)


def test_published_index_matches_questions_and_files():
    index = read_json(CONTENT / "recortes.json")
    with_image = {q["id"] for year in YEARS for q in read_json(CONTENT / f"preguntas-{year}.json")
                  if "imagen" in q}
    assert list(index) == sorted(index) and set(index) <= with_image
    routes = [route for id_, group in index.items() for route in group
              if re.fullmatch(rf"/content/img/recortes/{id_}(-[a-z])?\.webp", route)]
    assert len(routes) == len(set(routes)) == sum(map(len, index.values()))
    assert {route.rsplit("/", 1)[1] for route in routes} == {
        file.name for file in (CONTENT / "img/recortes").iterdir()}
    for route in routes:
        with Image.open(BASE.parent / route.lstrip("/")) as image:
            assert image.format == "WEBP" and max(image.size) <= MAX_SIDE
