"""NLI verification layer.

Protocol: `NLIVerifier.entailment(premise, hypothesis) -> float` in [0, 1].

- Real backend (`NLI_BACKEND=hf`): DeBERTa-v3 MNLI via transformers (optional,
  heavy; imported lazily). Returns the softmax probability of the "entailment"
  class.
- Fallback (`HeuristicNLIVerifier`): DETERMINISTIC lexical-entailment
  approximation. Measures how well the hypothesis' content words are covered by
  the premise (IDF-agnostic coverage). Always in [0, 1]. Clearly not a learned
  NLI model, but reproducible offline.
"""

from __future__ import annotations

import re
from typing import Protocol, runtime_checkable

from app.config import settings

_TOKEN_RE = re.compile(r"[a-záéíóúñü0-9]+", re.IGNORECASE)

# Minimal Spanish stopword set so coverage focuses on content words.
_STOP = {
    "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "y", "o",
    "que", "en", "a", "es", "son", "con", "por", "para", "se", "su", "sus", "al",
    "lo", "le", "les", "como", "más", "pero", "este", "esta", "estos", "estas",
    "the", "a", "an", "of", "and", "or", "in", "to", "is", "are", "with", "for",
}


def _content_tokens(text: str) -> list[str]:
    return [t for t in _TOKEN_RE.findall((text or "").lower()) if t not in _STOP and len(t) > 2]


@runtime_checkable
class NLIVerifier(Protocol):
    name: str
    is_fallback: bool

    async def entailment(self, premise: str, hypothesis: str) -> float:
        ...


class HeuristicNLIVerifier:
    """DETERMINISTIC FALLBACK (lexical coverage, not a learned NLI model)."""

    is_fallback = True
    name = "heuristic-nli-fallback"

    async def entailment(self, premise: str, hypothesis: str) -> float:
        hyp = _content_tokens(hypothesis)
        if not hyp:
            return 0.0
        prem = set(_content_tokens(premise))
        if not prem:
            return 0.0
        covered = sum(1 for t in hyp if t in prem)
        score = covered / len(hyp)
        return max(0.0, min(1.0, score))


class HFNLIVerifier:
    """Real DeBERTa NLI. Requires transformers (+ torch)."""

    is_fallback = False

    def __init__(self, model_name: str | None = None) -> None:
        from transformers import pipeline  # lazy, optional

        self.model_name = model_name or settings.NLI_MODEL
        self._pipe = pipeline("text-classification", model=self.model_name, top_k=None)
        self.name = f"hf:{self.model_name}"

    async def entailment(self, premise: str, hypothesis: str) -> float:
        results = self._pipe({"text": premise, "text_pair": hypothesis})
        rows = results[0] if isinstance(results[0], list) else results
        for row in rows:
            if str(row["label"]).lower().startswith("entail"):
                return float(row["score"])
        return 0.0


_verifier: NLIVerifier | None = None


def get_nli_verifier() -> NLIVerifier:
    global _verifier
    if _verifier is not None:
        return _verifier

    if settings.NLI_BACKEND == "hf":
        try:
            _verifier = HFNLIVerifier()
            return _verifier
        except Exception:
            pass

    _verifier = HeuristicNLIVerifier()
    return _verifier


def reset_nli_verifier() -> None:
    global _verifier
    _verifier = None
