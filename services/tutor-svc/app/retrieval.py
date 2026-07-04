"""Hybrid retrieval: BM25 (lexical) + vector (cosine) fused with RRF.

Pure-Python implementation (no numpy / no pgvector) so it runs in dev/test.
In production the vector leg would be delegated to pgvector; the BM25 leg and
the RRF fusion are identical.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Awaitable, Callable, Dict, List, Optional, Sequence, Tuple

from app.embeddings import get_embedding_provider, tokenize

# Un buscador vectorial recibe el vector de consulta y devuelve [(chunk_id, sim)].
VectorSearcher = Callable[[Sequence[float], int], Awaitable[List[Tuple[str, float]]]]


@dataclass
class RetrievedChunk:
    chunk_id: str
    source_id: str
    title: str
    snippet: str
    score: float
    rank: int = 0

    def citation(self) -> dict:
        return {
            "chunk_id": self.chunk_id,
            "source_id": self.source_id,
            "title": self.title,
            "snippet": self.snippet,
        }


class BM25:
    """Okapi BM25 over a fixed corpus of pre-tokenized documents."""

    def __init__(self, corpus_tokens: Sequence[Sequence[str]], k1: float = 1.5, b: float = 0.75):
        self.corpus_tokens = [list(doc) for doc in corpus_tokens]
        self.k1 = k1
        self.b = b
        self.n_docs = len(self.corpus_tokens)
        self.doc_len = [len(doc) for doc in self.corpus_tokens]
        self.avgdl = (sum(self.doc_len) / self.n_docs) if self.n_docs else 0.0

        # document frequency per term
        self.df: Dict[str, int] = {}
        self.tf: List[Dict[str, int]] = []
        for doc in self.corpus_tokens:
            counts: Dict[str, int] = {}
            for tok in doc:
                counts[tok] = counts.get(tok, 0) + 1
            self.tf.append(counts)
            for tok in counts:
                self.df[tok] = self.df.get(tok, 0) + 1

        # idf with the standard BM25 (+1 smoothed) formulation, floored at 0
        self.idf: Dict[str, float] = {}
        for tok, df in self.df.items():
            self.idf[tok] = math.log(1 + (self.n_docs - df + 0.5) / (df + 0.5))

    def scores(self, query_tokens: Sequence[str]) -> List[float]:
        out: List[float] = []
        for i in range(self.n_docs):
            counts = self.tf[i]
            dl = self.doc_len[i]
            score = 0.0
            for tok in query_tokens:
                if tok not in counts:
                    continue
                idf = self.idf.get(tok, 0.0)
                freq = counts[tok]
                denom = freq + self.k1 * (1 - self.b + self.b * dl / (self.avgdl or 1))
                score += idf * (freq * (self.k1 + 1)) / (denom or 1)
            out.append(score)
        return out

    def rank(self, query_tokens: Sequence[str]) -> List[int]:
        """Return doc indices sorted by descending score (stable on ties)."""
        scored = list(enumerate(self.scores(query_tokens)))
        scored.sort(key=lambda x: (-x[1], x[0]))
        return [i for i, s in scored if s > 0]


def cosine(a: Sequence[float], b: Sequence[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def vector_rank(query_vec: Sequence[float], doc_vecs: Sequence[Sequence[float]]) -> List[int]:
    scored = [(i, cosine(query_vec, v)) for i, v in enumerate(doc_vecs)]
    scored.sort(key=lambda x: (-x[1], x[0]))
    return [i for i, s in scored if s > 0]


def rrf_fuse(rankings: Sequence[Sequence[int]], k: int = 60) -> List[tuple[int, float]]:
    """Reciprocal Rank Fusion.

    Each ranking is a list of doc indices ordered best-first. The fused score
    of a doc is sum over rankings of 1 / (k + rank), rank being 1-based.
    Returns (doc_index, fused_score) sorted by descending score.
    """
    fused: Dict[int, float] = {}
    for ranking in rankings:
        for position, doc_idx in enumerate(ranking, start=1):
            fused[doc_idx] = fused.get(doc_idx, 0.0) + 1.0 / (k + position)
    ordered = sorted(fused.items(), key=lambda x: (-x[1], x[0]))
    return ordered


class HybridRetriever:
    """Fuses BM25 and vector search over a list of chunk dicts.

    Each chunk dict must expose: id, source_id, title, content, embedding (opt).
    """

    def __init__(self, rrf_k: int = 60, vector_searcher: Optional[VectorSearcher] = None):
        self.rrf_k = rrf_k
        self.embedder = get_embedding_provider()
        # Si se inyecta, la pierna vectorial se resuelve en el store real
        # (pgvector) en vez del coseno en memoria.
        self.vector_searcher = vector_searcher

    @staticmethod
    def _snippet(content: str, limit: int = 240) -> str:
        content = " ".join((content or "").split())
        return content if len(content) <= limit else content[:limit].rstrip() + "…"

    async def retrieve(self, query: str, chunks: List[dict], top_k: int = 10) -> List[RetrievedChunk]:
        if not chunks:
            return []

        corpus_tokens = [tokenize(c["content"]) for c in chunks]
        bm25 = BM25(corpus_tokens)
        bm25_ranking = bm25.rank(tokenize(query))

        query_vec = (await self.embedder.embed([query]))[0]

        if self.vector_searcher is not None:
            # Pierna vectorial real (pgvector): el ranking viene de la BD por
            # similitud coseno. Mapeamos chunk_id -> índice local del corpus.
            id_to_idx = {c["id"]: i for i, c in enumerate(chunks)}
            hits = await self.vector_searcher(query_vec, max(top_k, len(chunks)))
            vec_ranking = [id_to_idx[cid] for cid, _sim in hits if cid in id_to_idx]
        else:
            # Coseno en memoria: usa embedding almacenado o lo calcula al vuelo.
            doc_vecs: List[List[float]] = []
            missing_idx: List[int] = []
            for i, c in enumerate(chunks):
                emb = c.get("embedding")
                if emb:
                    doc_vecs.append(list(emb))
                else:
                    doc_vecs.append([])
                    missing_idx.append(i)
            if missing_idx:
                computed = await self.embedder.embed([chunks[i]["content"] for i in missing_idx])
                for j, i in enumerate(missing_idx):
                    doc_vecs[i] = computed[j]
            vec_ranking = vector_rank(query_vec, doc_vecs)

        fused = rrf_fuse([bm25_ranking, vec_ranking], k=self.rrf_k)

        # If both legs returned nothing (empty query overlap), fall back to
        # BM25-then-vector order so we still surface context.
        if not fused:
            seen = []
            for idx in list(bm25_ranking) + list(vec_ranking) + list(range(len(chunks))):
                if idx not in seen:
                    seen.append(idx)
            fused = [(idx, 0.0) for idx in seen]

        results: List[RetrievedChunk] = []
        for rank, (idx, score) in enumerate(fused[:top_k], start=1):
            c = chunks[idx]
            results.append(
                RetrievedChunk(
                    chunk_id=c["id"],
                    source_id=c["source_id"],
                    title=c["title"],
                    snippet=self._snippet(c["content"]),
                    score=round(score, 6),
                    rank=rank,
                )
            )
        return results
