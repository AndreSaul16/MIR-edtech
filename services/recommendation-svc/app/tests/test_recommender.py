"""Unit tests for the pure recommendation engine."""
import pytest

from app.recommender import (
    collaborative_scores,
    content_based_scores,
    cosine_similarity,
    gap_scores,
    hybrid_recommend,
    jaccard_similarity,
    normalize,
    tag_vector,
)


# --- similarity primitives -------------------------------------------------
def test_jaccard_basic():
    assert jaccard_similarity({"a", "b"}, {"a", "b"}) == 1.0
    assert jaccard_similarity({"a", "b"}, {"b", "c"}) == 1 / 3
    assert jaccard_similarity(set(), set()) == 0.0
    assert jaccard_similarity({"a"}, set()) == 0.0


def test_cosine_basic():
    v = tag_vector(["a", "a", "b"])
    assert v == {"a": 2.0, "b": 1.0}
    assert cosine_similarity(v, v) == pytest.approx(1.0)
    assert cosine_similarity({}, v) == 0.0
    assert cosine_similarity({"a": 1}, {"z": 1}) == 0.0


# --- content-based ---------------------------------------------------------
def test_content_based_ranks_by_tag_overlap():
    profile = ["cardio", "ecg", "arrhythmia"]
    candidates = {
        "item_close": ["cardio", "ecg"],
        "item_far": ["nephro"],
        "item_partial": ["cardio", "renal"],
    }
    scores = content_based_scores(profile, candidates, metric="jaccard")
    assert scores["item_close"] > scores["item_partial"] > scores["item_far"]
    assert scores["item_far"] == 0.0


def test_content_based_cosine_metric():
    profile = ["cardio", "cardio", "ecg"]
    candidates = {"a": ["cardio", "ecg"], "b": ["ecg"]}
    scores = content_based_scores(profile, candidates, metric="cosine")
    assert scores["a"] > scores["b"] > 0.0


# --- collaborative filtering ----------------------------------------------
def test_collaborative_co_occurrence():
    interactions = {
        "u1": {"i1", "i2"},
        "u2": {"i1", "i2", "i3"},   # heavy overlap with u1 -> recommends i3
        "u3": {"i9"},               # no overlap -> ignored
    }
    scores = collaborative_scores("u1", interactions)
    assert "i3" in scores
    assert scores["i3"] > 0.0
    # already-seen items are not recommended
    assert "i1" not in scores and "i2" not in scores
    # no-overlap user contributes nothing
    assert "i9" not in scores


def test_collaborative_empty_target():
    scores = collaborative_scores("nobody", {"u2": {"i1"}})
    assert scores == {}


# --- gap scoring & fusion --------------------------------------------------
def test_gap_scores_maps_domain_weakness():
    domains = {"i1": "cardio", "i2": "nephro", "i3": "cardio"}
    gaps = {"cardio": 0.8, "nephro": 0.1}
    scores = gap_scores(domains, gaps)
    assert scores == {"i1": 0.8, "i2": 0.1, "i3": 0.8}


def test_normalize_scales_to_unit():
    assert normalize({"a": 2.0, "b": 4.0}) == {"a": 0.5, "b": 1.0}
    assert normalize({}) == {}
    assert normalize({"a": 0.0}) == {"a": 0.0}


def test_hybrid_fusion_weights_and_excludes():
    content = {"i1": 1.0, "i2": 0.0}
    collab = {"i2": 1.0}
    gaps = {"i1": 0.0, "i2": 1.0}
    ranked = hybrid_recommend(
        content, collab, gaps, weights=(0.4, 0.3, 0.3), top_n=10, exclude={"i3"}
    )
    ranked_map = dict(ranked)
    # i2 gets CF + gap weight, i1 only content weight -> i2 should win
    assert ranked[0][0] == "i2"
    assert ranked_map["i2"] > ranked_map["i1"]


def test_hybrid_respects_top_n_and_determinism():
    content = {f"i{n}": 1.0 for n in range(20)}
    ranked = hybrid_recommend(content, {}, {}, top_n=5)
    assert len(ranked) == 5
    # deterministic tie-break by item_id
    assert [i for i, _ in ranked] == sorted(i for i, _ in ranked)
