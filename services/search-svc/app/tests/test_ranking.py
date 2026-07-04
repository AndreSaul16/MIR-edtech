"""Pure-logic tests for the BM25-lite ranker (no DB, no app)."""
from app.ranking import tokenize, rank, score_document


def test_tokenize_lowercases_and_splits():
    assert tokenize("Insuficiencia Cardíaca AGUDA") == [
        "insuficiencia",
        "cardíaca",
        "aguda",
    ]
    assert tokenize("") == []
    assert tokenize(None) == []


def test_rank_orders_by_term_relevance():
    docs = [
        {"id": "a", "text": "insuficiencia cardiaca congestiva tratamiento"},
        {"id": "b", "text": "diabetes mellitus tipo 2 insulina"},
        {"id": "c", "text": "insuficiencia cardiaca aguda insuficiencia"},
    ]
    ranked = rank("insuficiencia cardiaca", docs)
    ids = [r.doc_id for r in ranked]
    # 'c' repeats the query terms most -> should outrank 'a'; 'b' has none.
    assert ids[0] == "c"
    assert "a" in ids
    assert "b" not in ids


def test_rank_returns_empty_for_no_match_or_empty_query():
    docs = [{"id": "a", "text": "nefrologia glomerulonefritis"}]
    assert rank("cardiologia", docs) == []
    assert rank("", docs) == []
    assert rank("cardiologia", []) == []


def test_rank_scores_are_positive_and_descending():
    docs = [
        {"id": "a", "text": "asma bronquial"},
        {"id": "b", "text": "asma asma asma severa"},
    ]
    ranked = rank("asma", docs)
    scores = [r.score for r in ranked]
    assert all(s > 0 for s in scores)
    assert scores == sorted(scores, reverse=True)


def test_score_document_zero_when_no_query_terms():
    assert score_document([], ["asma"], 1, 1.0, {"asma": 1}, 1) == 0.0
