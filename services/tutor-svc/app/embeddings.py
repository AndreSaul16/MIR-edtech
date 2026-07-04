"""Abstract embedding layer.

Two backends selected by env `EMBEDDINGS_BACKEND`:

- "hf"   -> real BioBERT sentence embeddings via sentence-transformers (optional,
            heavy dependency; imported lazily behind try/except).
- "hash" -> HashingEmbeddingProvider, a DETERMINISTIC FALLBACK (no network, no
            model download). It is a signed hashing vectorizer over word tokens,
            L2-normalized to `EMBEDDING_DIM` dimensions. Clearly NOT semantic —
            it exists so retrieval works offline and reproducibly in dev/test.
"""

from __future__ import annotations

import hashlib
import math
import re
from typing import List, Protocol, runtime_checkable

from app.config import settings

_TOKEN_RE = re.compile(r"[a-záéíóúñü0-9]+", re.IGNORECASE)


def tokenize(text: str) -> List[str]:
    return _TOKEN_RE.findall((text or "").lower())


@runtime_checkable
class EmbeddingProvider(Protocol):
    name: str
    dim: int

    async def embed(self, texts: List[str]) -> List[List[float]]:
        ...


class HashingEmbeddingProvider:
    """DETERMINISTIC FALLBACK embedding provider (not a learned model).

    Uses a stable md5 hash per token to pick a bucket and a sign, accumulates a
    bag-of-words vector, then L2-normalizes. Same input -> same output, always.
    """

    is_fallback = True

    def __init__(self, dim: int | None = None) -> None:
        self.dim = dim or settings.EMBEDDING_DIM
        self.name = f"hashing-fallback-{self.dim}"

    def _embed_one(self, text: str) -> List[float]:
        vec = [0.0] * self.dim
        for tok in tokenize(text):
            digest = hashlib.md5(tok.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:4], "big") % self.dim
            sign = 1.0 if digest[4] & 1 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec))
        if norm > 0:
            vec = [v / norm for v in vec]
        return vec

    async def embed(self, texts: List[str]) -> List[List[float]]:
        return [self._embed_one(t) for t in texts]


class HFEmbeddingProvider:
    """Real BioBERT embeddings. Requires `sentence-transformers` (+ torch).

    Imported lazily so the service starts without the heavy dependency.
    """

    is_fallback = False

    def __init__(self, model_name: str | None = None) -> None:
        from sentence_transformers import SentenceTransformer  # lazy, optional

        self.model_name = model_name or settings.HF_EMBEDDING_MODEL
        self._model = SentenceTransformer(self.model_name)
        self.dim = int(self._model.get_sentence_embedding_dimension())
        self.name = f"hf:{self.model_name}"

    async def embed(self, texts: List[str]) -> List[List[float]]:
        vectors = self._model.encode(list(texts), normalize_embeddings=True)
        return [list(map(float, v)) for v in vectors]


_provider: EmbeddingProvider | None = None


def get_embedding_provider() -> EmbeddingProvider:
    """Singleton selected by env. Falls back to hashing on any HF failure."""
    global _provider
    if _provider is not None:
        return _provider

    if settings.EMBEDDINGS_BACKEND == "hf":
        try:
            _provider = HFEmbeddingProvider()
            return _provider
        except Exception:
            # Model / dependency unavailable -> deterministic fallback.
            pass

    _provider = HashingEmbeddingProvider()
    return _provider


def reset_embedding_provider() -> None:
    global _provider
    _provider = None
