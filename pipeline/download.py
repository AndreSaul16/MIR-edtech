"""Download official FSE sources from the editable sources.json manifest."""
from __future__ import annotations

if __package__ in (None, ""):
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "pipeline"

import argparse
import base64
import hashlib
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

import pymupdf as fitz
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from .common import Paths, YEARS, cli_error, read_json, write_json

FSE = "https://fse.sanidad.gob.es"


class Downloader:
    def __init__(self, *, read_timeout: float = 120, retries: int = 3) -> None:
        if read_timeout <= 0 or retries < 0:
            raise ValueError("timeout debe ser positivo y retries >= 0")
        self.session = requests.Session()
        self.read_timeout = read_timeout
        retry = Retry(total=retries, backoff_factor=0.8, status_forcelist=[429, 500, 502, 503, 504])
        self.session.mount("https://", HTTPAdapter(max_retries=retry))
        self.session.headers["User-Agent"] = "MIR-content-pipeline/1.0 (official educational archive)"
        self.authenticated = False

    def public_session(self) -> None:
        """Same anonymous session used by the public site; no user credentials."""
        state = str(uuid.uuid4())
        self.session.headers.update({"X-XSRF-TOKEN": state, "Process-Type": "MENU",
                                     "Process-Check": "false", "Proceso-Id": "ce-01"})
        response = self.session.post(FSE + "/hera/oauth/api/v1/oidc/token", timeout=(15, self.read_timeout), json={
            "client_id": "herapublico", "code": None, "state": state, "grant_type": "session_id"})
        response.raise_for_status()
        body = response.json()
        if body.get("user_id") != "ANONIMO" or not body.get("token"):
            raise ValueError("No se ha obtenido una sesión pública anónima FSE")
        self.session.headers["Authorization"] = "Bearer " + body["token"]
        self.authenticated = True

    def fetch(self, url: str) -> requests.Response:
        api = url.startswith(FSE + "/hera/api/")
        if api and not self.authenticated:
            self.public_session()
        response = self.session.get(url, timeout=(15, self.read_timeout))
        if api and response.status_code == 401:
            self.public_session()
            response = self.session.get(url, timeout=(15, self.read_timeout))
        response.raise_for_status()
        return response


def check_pdf(data: bytes, entry: dict, official_name: str | None = None) -> None:
    if not data.startswith(b"%PDF-"):
        raise ValueError("La respuesta no es un PDF (posible HTML/error del portal)")
    with fitz.open(stream=data, filetype="pdf") as doc:
        if doc.page_count == 0:
            raise ValueError("PDF vacío")
        text = "\n".join(page.get_text(sort=True) for page in list(doc)[:2]).upper()
        if entry["kind"] == "imagenes" and not any(page.get_images() or page.get_drawings() for page in doc):
            raise ValueError("El PDF de imágenes oficial está vacío: no contiene imágenes ni gráficos")
    suffix = "0_C" if entry["kind"] == "examen" else "I"
    named = official_name == f"Cuaderno_{entry['convocatoria']}_M_{suffix}.pdf"
    if "MEDICINA" not in text and not named:
        raise ValueError("PDF no identificado como MEDICINA")
    if str(entry["convocatoria"]) not in text and not named:
        raise ValueError(f"PDF no identificado como convocatoria {entry['convocatoria']}")
    declared_years = re.findall(r"PRUEBAS\s+SELECTIVAS\s+(20\d{2})", text)
    if any(int(y) != entry["convocatoria"] for y in declared_years):
        raise ValueError("El año declarado dentro del PDF no corresponde a la convocatoria solicitada")
    if entry["kind"] == "examen":
        versions = re.findall(r"VERSI[ÓO]N\s*[:\-]?\s*(\d+)\b", text)
        if (versions and any(int(v) != 0 for v in versions)) or (not versions and not named):
            raise ValueError("El cuaderno no identifica versión 0")
    if entry["kind"] == "respuestas":
        # Full definitive identity and 210 entries are checked by answers.py later.
        if "DEFINITIV" not in text or "PROVISIONAL" in text:
            raise ValueError("La plantilla PDF no se identifica como definitiva")


def download_entry(entry: dict, downloader: Downloader, paths: Paths, *, force: bool = False) -> dict:
    year, filename = entry["year"], entry["file"]
    if Path(filename).name != filename:
        raise ValueError("El nombre de archivo de sources.json debe ser simple")
    result = {"year": year, "file": filename, "url": entry.get("url")}
    if not entry.get("url"):
        return dict(result, status="missing", note=entry.get("note", "URL pendiente"))
    path = paths.raw(year) / filename
    receipt = path.with_suffix(path.suffix + ".source.json")
    if path.exists() and receipt.exists() and not force:
        old = read_json(receipt)
        if old.get("url") == entry["url"] and old.get("sha256") == hashlib.sha256(path.read_bytes()).hexdigest():
            try:
                if entry["kind"] == "respuestas_datos":
                    from .answers import parse_official_rows
                    parse_official_rows(read_json(path))
                else:
                    check_pdf(path.read_bytes(), entry, old.get("official_name"))
                return dict(result, status="cached", bytes=path.stat().st_size, sha256=old["sha256"])
            except (ValueError, RuntimeError):
                # Keep evidence of a bad official placeholder, but never reuse it as valid input.
                path.replace(path.with_suffix(path.suffix + ".rejected"))
    try:
        response = downloader.fetch(entry["url"])
        official_name = None
        if entry.get("format") == "fse-base64-pdf":
            body = response.json()
            if body.get("mimeType") != "application/pdf" or not body.get("content"):
                raise ValueError("El portal no devolvió un PDF en content")
            data = base64.b64decode(body["content"], validate=True)
            official_name = body.get("name")
        else:
            data = response.content
        if entry["kind"] == "respuestas_datos":
            from .answers import parse_official_rows
            parse_official_rows(json.loads(data))
        else:
            check_pdf(data, entry, official_name)
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(path.suffix + ".part")
        temp.write_bytes(data)
        temp.replace(path)
        digest = hashlib.sha256(data).hexdigest()
        provenance = dict(result, sha256=digest, bytes=len(data), final_url=response.url,
                          downloaded_at=datetime.now(timezone.utc).isoformat(),
                          convocatoria=entry["convocatoria"], kind=entry["kind"],
                          official_name=official_name,
                          definitive=entry.get("definitive", False))
        write_json(receipt, provenance)
        return dict(result, status="downloaded", bytes=len(data), sha256=digest)
    except (requests.RequestException, ValueError, OSError, RuntimeError) as exc:
        return dict(result, status="failed", note=str(exc))


def download_year(year: int, *, paths: Paths = Paths(), force: bool = False,
                  downloader: Downloader | None = None) -> list[dict]:
    manifest = read_json(paths.pipeline / "sources.json")
    entries = [e for e in manifest["sources"] if e["year"] == year]
    expected = {"examen.pdf", "imagenes.pdf", "respuestas.pdf"}
    if not expected <= {e["file"] for e in entries}:
        raise ValueError(f"sources.json no contiene los tres archivos para {year}")
    downloader = downloader or Downloader()
    results = []
    for entry in entries:
        row = download_entry(entry, downloader, paths, force=force)
        results.append(row)
        print(f"{year}/{row['file']}: {row['status']} {row.get('note', '')}", flush=True)
    write_json(paths.work(year) / "download-report.json", results)
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int, choices=range(2022, 2027), nargs="?")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--timeout", type=float, default=120, help="Timeout de lectura HTTP en segundos")
    parser.add_argument("--retries", type=int, default=3)
    args = parser.parse_args()
    paths = Paths()
    try:
        downloader = Downloader(read_timeout=args.timeout, retries=args.retries)
        results = [row for year in ([args.year] if args.year else YEARS)
                   for row in download_year(year, paths=paths, force=args.force, downloader=downloader)]
        write_json(paths.pipeline / "work" / "download-report.json", results)
        print(f"Descargados/en caché: {sum(r['status'] in ('downloaded', 'cached') for r in results)}; "
              f"pendientes/fallidos: {sum(r['status'] in ('missing', 'failed') for r in results)}")
        if any(row["status"] in ("missing", "failed") for row in results):
            raise SystemExit(1)
    except (ValueError, OSError) as exc:
        cli_error(exc)


if __name__ == "__main__":
    main()
