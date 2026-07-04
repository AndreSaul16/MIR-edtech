"""Orquestación CoD (Chain of Density) + CoVe (Chain of Verification).

- CoD: genera el caso en N pasadas, cada una más densa en detalle clínico
  (RF-133). Se apoya en el proveedor LLM abstracto (real o fallback determinista).
- CoVe: verifica la consistencia clínica del caso generado (RF-134): exactamente
  una opción correcta, opciones no vacías ni duplicadas, enunciado/diagnóstico/
  explicación presentes y coherentes. Devuelve (verificado, notas).
"""

from __future__ import annotations

from typing import List, Optional, Tuple

from app.config import settings
from app.llm import CaseLLMProvider, get_case_provider


def run_chain_of_density(
    params: dict, provider: Optional[CaseLLMProvider] = None, passes: Optional[int] = None
) -> Tuple[dict, int]:
    """Ejecuta las pasadas CoD y devuelve (caso, nº_pasadas_completadas)."""
    provider = provider or get_case_provider()
    passes = passes or settings.COD_PASSES
    case: Optional[dict] = None
    completed = 0
    for i in range(passes):
        case = provider.densify(params, case, i)
        completed += 1
    return case or {}, completed


def run_chain_of_verification(case: dict) -> Tuple[bool, List[str]]:
    """Verifica consistencia clínica interna del caso (CoVe)."""
    notes: List[str] = []

    stem = (case.get("stem") or "").strip()
    if len(stem) < 20:
        notes.append("Enunciado ausente o demasiado corto.")

    if not (case.get("diagnosis") or "").strip():
        notes.append("Diagnóstico ausente.")

    if not (case.get("explanation") or "").strip():
        notes.append("Explicación ausente.")

    options = case.get("options") or []
    if len(options) < 2:
        notes.append("Se requieren al menos 2 opciones.")
    texts = [(o.get("text") or "").strip().lower() for o in options]
    if any(not t for t in texts):
        notes.append("Hay opciones vacías.")
    if len(set(texts)) != len(texts):
        notes.append("Hay opciones duplicadas.")

    correct = case.get("correct_answer")
    labels = [o.get("label") for o in options]
    if correct not in labels:
        notes.append("La respuesta correcta no corresponde a ninguna opción.")

    # Coherencia semántica mínima: el tratamiento de primera línea (opción
    # correcta) debe reflejarse en la explicación. Se compara por solape de
    # prefijos de 5 caracteres sobre términos significativos (len>=5) para
    # tolerar variación morfológica (p. ej. "retirar" ↔ "retirando").
    if correct in labels:
        correct_text = next(o.get("text", "") for o in options if o.get("label") == correct)
        if not _shares_significant_term(correct_text, case.get("explanation") or ""):
            notes.append(
                "La opción correcta no aparece reforzada en la explicación "
                "(posible incoherencia terapéutica)."
            )

    return (len(notes) == 0), notes


def _significant_prefixes(text: str) -> set[str]:
    return {w[:5] for w in "".join(
        c.lower() if c.isalnum() or c.isspace() else " " for c in text
    ).split() if len(w) >= 5}


def _shares_significant_term(a: str, b: str) -> bool:
    return bool(_significant_prefixes(a) & _significant_prefixes(b))


def generate_case(params: dict) -> dict:
    """Pipeline completo: CoD → CoVe. Devuelve el caso enriquecido con metadatos."""
    provider = get_case_provider()
    case, cod_passes = run_chain_of_density(params, provider)
    cove_verified, cove_notes = run_chain_of_verification(case)
    case["cod_passes"] = cod_passes
    case["cove_verified"] = cove_verified
    case["cove_notes"] = cove_notes
    case["ai_model"] = provider.name
    case["ai_generated"] = True
    case["status"] = "draft"  # entra a la cola de revisión médica
    return case
