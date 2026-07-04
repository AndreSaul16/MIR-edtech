import pytest

from app.embeddings import tokenize
from app.retrieval import BM25, HybridRetriever, cosine, rrf_fuse, vector_rank


def test_bm25_ranks_by_relevance():
    docs = [
        "diabetes glucemia diagnóstico ayunas",
        "hipertensión presión arterial sistólica",
        "sepsis antibióticos cristaloides reanimación",
    ]
    bm25 = BM25([tokenize(d) for d in docs])
    ranking = bm25.rank(tokenize("diagnóstico de diabetes glucemia"))
    assert ranking, "BM25 should return matches"
    assert ranking[0] == 0  # the diabetes doc is most relevant


def test_bm25_ignores_unrelated_query():
    docs = ["diabetes glucemia", "sepsis antibióticos"]
    bm25 = BM25([tokenize(d) for d in docs])
    assert bm25.rank(tokenize("astronomía planetas")) == []


def test_rrf_fuses_rankings():
    # Doc 2 is #1 in both rankings -> must win outright.
    r1 = [2, 1, 3]
    r2 = [2, 4, 1]
    fused = rrf_fuse([r1, r2], k=60)
    order = [doc for doc, _ in fused]
    assert order[0] == 2
    scores = dict(fused)
    # Doc 2 (top of both) beats doc 4 (present in only one).
    assert scores[2] > scores[4]
    # Doc 1 (present in both) beats doc 3 (present in only one).
    assert scores[1] > scores[3]


def test_rrf_score_formula():
    fused = dict(rrf_fuse([[5]], k=60))
    assert fused[5] == pytest.approx(1 / 61)


def test_cosine_and_vector_rank():
    assert cosine([1, 0], [1, 0]) == pytest.approx(1.0)
    assert cosine([1, 0], [0, 1]) == pytest.approx(0.0)
    ranking = vector_rank([1, 0], [[0, 1], [1, 0], [0.9, 0.1]])
    assert ranking[0] == 1  # exact match first


async def test_hybrid_retriever_returns_citations(seed_chunks):
    retriever = HybridRetriever(rrf_k=60)
    results = await retriever.retrieve("criterios diagnósticos de diabetes", seed_chunks, top_k=3)
    assert results
    assert results[0].chunk_id == "c1"  # diabetes chunk ranked first
    cit = results[0].citation()
    assert set(cit) == {"chunk_id", "source_id", "title", "snippet"}
    assert cit["snippet"]
