"""Capa LLM abstracta para generación de casos clínicos.

Protocolo: `CaseLLMProvider.densify(params, prior_case, pass_index) -> dict`
devuelve una versión del caso (más densa en cada pasada CoD).

Los proveedores reales (OpenAI/Anthropic/Google) leen su clave de env e importan
su SDK de forma perezosa; si falta la clave o el SDK, `is_available()` es False y
no se seleccionan. `TemplateCaseProvider` es un FALLBACK DETERMINISTA (no llama a
ningún modelo): compone el caso a partir de una base de conocimiento clínica por
especialidad, garantizando casos coherentes y reproducibles offline y en tests.
"""

from __future__ import annotations

from typing import List, Optional, Protocol, runtime_checkable

from app.config import settings
from app.knowledge import CLINICAL_KB, fallback_topic


@runtime_checkable
class CaseLLMProvider(Protocol):
    name: str
    is_fallback: bool

    def densify(self, params: dict, prior_case: Optional[dict], pass_index: int) -> dict:
        ...


def _topic_key(params: dict) -> str:
    tags = params.get("concept_tags") or []
    specialty = (params.get("specialty") or "").lower()
    for candidate in [*[t.lower() for t in tags], specialty]:
        if candidate in CLINICAL_KB:
            return candidate
    return fallback_topic()


class TemplateCaseProvider:
    """FALLBACK DETERMINISTA (no generativo) basado en plantillas clínicas.

    Chain of Density: cada `pass_index` añade una capa de detalle:
      - pass 0: presentación básica + diagnóstico + opciones.
      - pass 1: densifica con antecedentes y hallazgos exploratorios.
      - pass 2: añade laboratorio/imagen y matices fisiopatológicos.
    """

    is_fallback = True
    name = "template-deterministic-fallback"

    def densify(self, params: dict, prior_case: Optional[dict], pass_index: int) -> dict:
        key = _topic_key(params)
        kb = CLINICAL_KB[key]
        difficulty = float(params.get("difficulty", 0.0) or 0.0)
        num_options = int(params.get("num_options", settings.DEFAULT_NUM_OPTIONS) or 4)

        case = dict(prior_case) if prior_case else {}
        case.setdefault("specialty", kb["specialty"])
        case.setdefault("concept_tags", params.get("concept_tags") or [key])
        case.setdefault("difficulty", difficulty)
        case.setdefault("type", params.get("type", "clinical_case"))

        # --- CoD pass 0: caso básico ---
        stem = f"{kb['presentation']}"
        if pass_index >= 1:
            # --- pass 1: antecedentes + exploración ---
            stem += f" {kb['history']} A la exploración: {kb['exam']}."
        if pass_index >= 2:
            # --- pass 2: labs / imagen + matiz ---
            stem += f" Pruebas complementarias: {kb['labs']}. {kb['nuance']}"

        options = _build_options(kb, num_options)
        case.update(
            {
                "stem": stem.strip(),
                "diagnosis": kb["diagnosis"],
                "options": options,
                "correct_answer": "A",  # A es siempre la de primera línea (barajable aguas abajo)
                "explanation": kb["explanation"],
                "density_level": pass_index + 1,
            }
        )
        return case


def _build_options(kb: dict, num_options: int) -> List[dict]:
    labels = ["A", "B", "C", "D", "E"][: max(2, min(num_options, 5))]
    texts = [kb["first_line"], *kb["distractors"]][: len(labels)]
    return [{"label": lab, "text": txt} for lab, txt in zip(labels, texts)]


# --- Proveedores reales (perezosos; no se activan sin clave) -----------------
class _RealProviderBase:
    is_fallback = False

    def __init__(self, name: str):
        self.name = name

    def densify(self, params: dict, prior_case: Optional[dict], pass_index: int) -> dict:  # pragma: no cover
        # Punto de integración: aquí se llamaría al SDK real con un prompt CoD.
        # Sin clave nunca se instancia (get_case_provider filtra por disponibilidad).
        raise NotImplementedError


def _openai_available() -> bool:
    if not settings.OPENAI_API_KEY:
        return False
    try:  # pragma: no cover - depende de entorno con SDK+clave
        import openai  # noqa: F401
        return True
    except Exception:
        return False


def _anthropic_available() -> bool:
    if not settings.ANTHROPIC_API_KEY:
        return False
    try:  # pragma: no cover
        import anthropic  # noqa: F401
        return True
    except Exception:
        return False


def _google_available() -> bool:
    if not settings.GOOGLE_API_KEY:
        return False
    try:  # pragma: no cover
        import google.generativeai  # noqa: F401
        return True
    except Exception:
        return False


_provider: Optional[CaseLLMProvider] = None


def get_case_provider() -> CaseLLMProvider:
    """Singleton: primer proveedor real disponible según env, o el fallback."""
    global _provider
    if _provider is not None:
        return _provider

    choice = settings.LLM_PROVIDER
    if choice in ("auto", "openai") and _openai_available():  # pragma: no cover
        _provider = _RealProviderBase(f"openai:{settings.OPENAI_MODEL}")
    elif choice in ("auto", "anthropic") and _anthropic_available():  # pragma: no cover
        _provider = _RealProviderBase(f"anthropic:{settings.ANTHROPIC_MODEL}")
    elif choice in ("auto", "google") and _google_available():  # pragma: no cover
        _provider = _RealProviderBase(f"google:{settings.GOOGLE_MODEL}")
    else:
        _provider = TemplateCaseProvider()
    return _provider


def reset_case_provider() -> None:
    global _provider
    _provider = None
