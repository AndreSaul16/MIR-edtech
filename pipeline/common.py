from __future__ import annotations

import hashlib
import json
import os
import re
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

BASE = Path(__file__).resolve().parent
YEARS = tuple(range(2026, 2021, -1))
IMAGE_REF = re.compile(
    r"\bim[áa]gen(?:es)?\s*(?:n[.º°o]*\s*)?"
    r"(\d+[a-z]?(?:\s*(?:,|y|e|/)\s*\d+[a-z]?)*)\b", re.IGNORECASE)


@dataclass(frozen=True)
class Paths:
    pipeline: Path = BASE
    content: Path = BASE.parent / "content"

    def raw(self, year: int) -> Path:
        return self.pipeline / "raw" / str(year)

    def work(self, year: int) -> Path:
        return self.pipeline / "work" / str(year)

    def stage(self, year: int) -> Path:
        return self.work(year) / "publish"


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    """Atomic replacement: an interruption never leaves a partial cache/output."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(value, stream, ensure_ascii=False, indent=2, allow_nan=False)
            stream.write("\n")
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


def fingerprint(*values: Any) -> str:
    return hashlib.sha256(json.dumps(values, ensure_ascii=False, sort_keys=True,
                                     default=str).encode()).hexdigest()


def image_refs(text: str) -> list[int]:
    # Some official PDFs wrap the label itself: IMA-\nGEN, even after whitespace folding.
    text = re.sub(r"\bim[áa]-\s*gen", "imagen", text, flags=re.IGNORECASE)
    return sorted({int(n) for match in IMAGE_REF.findall(text) for n in re.findall(r"\d+", match)})


def image_name(year: int, ref: int) -> str:
    return f"img/{year}-img{ref}.webp"


def public_question(question: dict) -> dict:
    return {k: v for k, v in question.items() if k != "imagen_ref"}


def cli_error(exc: Exception) -> None:
    raise SystemExit(f"ERROR: {exc}") from exc
