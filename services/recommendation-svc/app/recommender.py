"""
Hybrid recommendation engine — pure, testable functions (no DB, no IO).

Three signals are combined:
  1. Content-based  — similarity between an item's concept-tag set and a user's
     tag profile (Jaccard or cosine over tag multisets).
  2. Collaborative filtering — user-item co-occurrence: items engaged by users
     whose interaction history overlaps with the target user.
  3. Domain gaps — items belonging to specialties where the user is weak
     (e.g. from DKT p_mastery or observed error rate) are boosted.

The three normalized score maps are fused with configurable weights.
"""
from __future__ import annotations

import math
from collections import defaultdict
from typing import Iterable, Mapping


# --------------------------------------------------------------------------- #
# Similarity primitives
# --------------------------------------------------------------------------- #
def jaccard_similarity(a: Iterable[str], b: Iterable[str]) -> float:
    """|A ∩ B| / |A ∪ B|. Returns 0.0 for two empty sets."""
    sa, sb = set(a), set(b)
    union = sa | sb
    if not union:
        return 0.0
    return len(sa & sb) / len(union)


def tag_vector(tags: Iterable[str]) -> dict[str, float]:
    """Turn a tag list into a term-frequency vector (multiset counts)."""
    v: dict[str, float] = defaultdict(float)
    for t in tags:
        v[t] += 1.0
    return dict(v)


def cosine_similarity(a: Mapping[str, float], b: Mapping[str, float]) -> float:
    """Cosine similarity between two sparse term-frequency vectors."""
    if not a or not b:
        return 0.0
    common = set(a) & set(b)
    dot = sum(a[k] * b[k] for k in common)
    na = math.sqrt(sum(x * x for x in a.values()))
    nb = math.sqrt(sum(x * x for x in b.values()))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


# --------------------------------------------------------------------------- #
# Content-based scoring
# --------------------------------------------------------------------------- #
def content_based_scores(
    profile_tags: Iterable[str],
    candidates: Mapping[str, Iterable[str]],
    metric: str = "jaccard",
) -> dict[str, float]:
    """
    Score each candidate item by tag similarity to the user's tag profile.

    ``profile_tags`` is the aggregate tag list of items the user engaged with;
    ``candidates`` maps item_id -> its concept-tag list.
    """
    if metric == "cosine":
        pvec = tag_vector(profile_tags)
        return {
            item: cosine_similarity(pvec, tag_vector(tags))
            for item, tags in candidates.items()
        }
    profile = set(profile_tags)
    return {
        item: jaccard_similarity(profile, tags)
        for item, tags in candidates.items()
    }


# --------------------------------------------------------------------------- #
# Collaborative filtering (user-item co-occurrence)
# --------------------------------------------------------------------------- #
def collaborative_scores(
    target_user: str,
    interactions: Mapping[str, Iterable[str]],
) -> dict[str, float]:
    """
    Simple neighbourhood CF. ``interactions`` maps user_id -> set of item_ids.

    For every other user, cosine-style overlap with the target defines a
    neighbour weight; items that neighbours engaged with but the target has not
    accumulate that weight. Items already seen by the target are excluded.
    """
    target_items = set(interactions.get(target_user, set()))
    scores: dict[str, float] = defaultdict(float)
    for user, items in interactions.items():
        if user == target_user:
            continue
        other = set(items)
        overlap = len(target_items & other)
        if overlap == 0 or not target_items or not other:
            continue
        sim = overlap / math.sqrt(len(target_items) * len(other))
        for it in other - target_items:
            scores[it] += sim
    return dict(scores)


# --------------------------------------------------------------------------- #
# Domain-gap scoring
# --------------------------------------------------------------------------- #
def gap_scores(
    item_domains: Mapping[str, str],
    gaps: Mapping[str, float],
) -> dict[str, float]:
    """
    Boost items whose specialty/domain has a large knowledge gap.

    ``gaps`` maps domain -> gap magnitude in [0, 1] (higher = weaker / more
    urgent to study). Items in unknown domains get 0.
    """
    return {item: float(gaps.get(dom, 0.0)) for item, dom in item_domains.items()}


# --------------------------------------------------------------------------- #
# Fusion
# --------------------------------------------------------------------------- #
def normalize(scores: Mapping[str, float]) -> dict[str, float]:
    """Min-nonneg / max normalization to [0, 1]. Empty -> empty."""
    if not scores:
        return {}
    mx = max(scores.values())
    if mx <= 0.0:
        return {k: 0.0 for k in scores}
    return {k: max(v, 0.0) / mx for k, v in scores.items()}


def hybrid_recommend(
    content: Mapping[str, float],
    collaborative: Mapping[str, float],
    gaps: Mapping[str, float],
    weights: tuple[float, float, float] = (0.4, 0.3, 0.3),
    top_n: int = 10,
    exclude: Iterable[str] | None = None,
) -> list[tuple[str, float]]:
    """
    Weighted fusion of the three normalized signals. Returns a descending list
    of ``(item_id, score)`` limited to ``top_n``. Ties break by item_id so the
    output is deterministic.
    """
    excl = set(exclude or ())
    wc, wcf, wg = weights
    cn = normalize(content)
    cl = normalize(collaborative)
    gp = normalize(gaps)
    keys = (set(cn) | set(cl) | set(gp)) - excl
    fused = {
        k: wc * cn.get(k, 0.0) + wcf * cl.get(k, 0.0) + wg * gp.get(k, 0.0)
        for k in keys
    }
    ranked = sorted(fused.items(), key=lambda kv: (-kv[1], kv[0]))
    return ranked[:top_n]
