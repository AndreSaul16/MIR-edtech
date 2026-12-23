from __future__ import annotations

from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Option = Annotated[int, Field(ge=1, le=4, strict=True)]
Number = Annotated[int, Field(ge=1, le=210, strict=True)]


class ExtractedQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    num: Number
    enunciado: Text
    opciones: Annotated[list[Text], Field(min_length=4, max_length=4)]
    imagen_ref: Annotated[int, Field(ge=1, strict=True)] | None


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    anio: Annotated[int, Field(ge=2022, le=2026, strict=True)]
    num: Number
    enunciado: Text
    opciones: Annotated[list[Text], Field(min_length=4, max_length=4)]
    correcta: Option | None
    reserva: bool
    imagen: Text | None = None
    imagen_pendiente: Literal[True] | None = None
    asignatura: Text
    tema: Text
    bibliografia: Text | None = None

    @field_validator("id")
    @classmethod
    def valid_id(cls, value: str) -> str:
        import re
        if not re.fullmatch(r"20\d{2}-\d{3}", value):
            raise ValueError("id debe ser YYYY-NNN")
        return value
