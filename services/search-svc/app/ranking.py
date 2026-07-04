"""Pure, dependency-free relevance ranking.

Full-text search must behave identically whether the store is Postgres or the
SQLite used in tests, so ranking is computed in Python here (never in SQL).
Implements a BM25-lite scorer with TF saturation + IDF over the candidate set.
Everything in this module is a pure function and unit-testable in isolation.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Iterable

_TOKEN_RE = re.compile(r"[a-záéíóúñü0-9]+", re.IGNORECASE)


def tokenize(text: str | None) -> list[str]:
    """Lowercase word/number tokenizer (Spanish-aware character class)."""
    if not text:
        return []
    return _TOKEN_RE.findall(text.lower())


@dataclass(frozen=True)
class ScoredDoc:
    doc_id: str
    score: float


def score_document(
    query_terms: Iterable[str],
    doc_terms: list[str],
    doc_len: int,
    avg_doc_len: float,
    doc_freq: dict[str, int],
    total_docs: int,
    k1: float = 1.5,
    b: float = 0.75,
) -> float:
    """BM25-lite score of a single document against the query terms."""
    query_terms = list(query_terms)
    if not query_terms or not doc_terms or total_docs == 0:
        return 0.0

    tf: dict[str, int] = {}
    for t in doc_terms:
        tf[t] = tf.get(t, 0) + 1

    norm = doc_len / avg_doc_len if avg_doc_len else 1.0
    score = 0.0
    for term in set(query_terms):
        f = tf.get(term, 0)
        if f == 0:
            continue
        df = doc_freq.get(term, 0)
        # +1 smoothing keeps IDF strictly positive for every candidate term.
        idf = math.log(1 + (total_docs - df + 0.5) / (df + 0.5))
        denom = f + k1 * (1 - b + b * norm)
        score += idf * (f * (k1 + 1)) / denom
    return score


def rank(query: str, documents: list[dict]) -> list[ScoredDoc]:
    """Rank documents by relevance to ``query`` (descending).

    ``documents`` is a list of ``{"id": str, "text": str}``. Only documents
    with a positive score are returned; ties keep input order (stable sort).
    """
    q_terms = tokenize(query)
    tokenized = [(d["id"], tokenize(d.get("text", ""))) for d in documents]
    total_docs = len(tokenized)
    if total_docs == 0 or not q_terms:
        return []

    avg_len = sum(len(terms) for _, terms in tokenized) / total_docs

    doc_freq: dict[str, int] = {}
    for _, terms in tokenized:
        for term in set(terms):
            doc_freq[term] = doc_freq.get(term, 0) + 1

    scored = [
        ScoredDoc(
            doc_id,
            score_document(q_terms, terms, len(terms), avg_len, doc_freq, total_docs),
        )
        for doc_id, terms in tokenized
    ]
    ranked = [s for s in scored if s.score > 0.0]
    ranked.sort(key=lambda s: s.score, reverse=True)
    return ranked
