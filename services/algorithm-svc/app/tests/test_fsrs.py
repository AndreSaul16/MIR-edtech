"""
Business-logic tests for FSRS-5 spaced repetition (app/spaced_repetition.py).

The installed `fsrs` package exposes `Scheduler` (not `FSRS`), so the library
import fails and the engine uses the pure-Python fallback `_review_pure`.
These tests assert on that fallback path, which is what runs in this environment.

The module ships *placeholder* default weights (not the real FSRS-5 optimized
weights). Directional / monotonic properties therefore only hold for a
well-behaved weight vector, so those tests build an engine with sane weights.
Structural invariants and calculate_quality are tested against the default engine.
"""
import pytest

from app.spaced_repetition import (
    FSRS5Card,
    FSRS5Engine,
    calculate_quality,
    fsrs_engine,
    _HAS_FSRS_LIB,
)


# Sane, monotonic weight vector for the pure-Python formula.
# Layout (index -> role):
#   0-3   hard:  coef, D^-pow, (S+1)^pow, R-coef      -> multiplies S by ~0.8
#   4,5   difficulty deltas (again / hard-good-easy)
#   6-9   again: coef, D^-pow, (S+1)^pow, D-coef      -> multiplies S by ~0.3
#   10-13 good:  coef, D^-pow, (S+1)^pow, R-coef      -> multiplies S by ~1.5
#   14    good difficulty delta
#   15-18 easy:  coef, D^-pow, (S+1)^pow, R-coef      -> multiplies S by ~2.5
SANE_WEIGHTS = (
    0.8, 0.0, 1.0, 0.0,
    1.0, 0.5,
    0.3, 0.0, 1.0, 0.0,
    1.5, 0.0, 1.0, 0.0,
    0.0,
    2.5, 0.0, 1.0, 0.0,
)


def _seasoned_card(stability=10.0, difficulty=5.0):
    """A card already in the review state with real accumulated stability."""
    return FSRS5Card(
        card_id="c",
        stability=stability,
        difficulty=difficulty,
        retrievability=0.9,
        state="review",
        elapsed_days=5.0,
        scheduled_days=stability,
        reps=3,
    )


def test_using_pure_fallback_branch():
    # Documents which branch the tests actually exercise in this environment.
    assert _HAS_FSRS_LIB is False
    assert fsrs_engine._fsrs is None


# --------------------------------------------------------------------------- #
# calculate_quality: correctness + response time -> rating 1..4
# --------------------------------------------------------------------------- #
def test_calculate_quality_incorrect_is_again():
    assert calculate_quality(False, 3000) == 1
    assert calculate_quality(False, 15000) == 1


@pytest.mark.parametrize(
    "response_time_ms,expected",
    [
        (5000, 4),   # ratio 3.0  -> easy
        (10000, 4),  # ratio 1.5  -> easy (boundary)
        (15000, 3),  # ratio 1.0  -> good
        (20000, 3),  # ratio 0.75 -> good (boundary)
        (30000, 2),  # ratio 0.5  -> hard
        (50000, 2),  # ratio 0.3  -> hard (boundary)
        (60000, 1),  # ratio 0.25 -> again (too slow)
    ],
)
def test_calculate_quality_correct_time_mapping(response_time_ms, expected):
    assert calculate_quality(True, response_time_ms, expected_time_ms=15000) == expected


def test_calculate_quality_clamps_tiny_response_time():
    # response_time_ms <= 100 is floored to 100, giving a huge ratio -> easy
    assert calculate_quality(True, 0) == 4
    assert calculate_quality(True, 50) == 4


# --------------------------------------------------------------------------- #
# review_card structural invariants (default engine, placeholder weights)
# --------------------------------------------------------------------------- #
def test_new_card_defaults():
    card = fsrs_engine.create_card("card-1")
    assert card.state == "new"
    assert card.stability == 0.0
    assert card.reps == 0
    assert card.difficulty == 1.0


def test_new_card_progresses_out_of_new_state():
    card = fsrs_engine.create_card("card-1")
    reviewed = fsrs_engine.review_card(card, 3)
    assert reviewed.state == "review"        # good -> review
    assert reviewed.reps == 1
    assert reviewed.last_review is not None
    assert reviewed.next_review is not None


def test_again_moves_card_to_relearning():
    card = _seasoned_card()
    reviewed = fsrs_engine.review_card(card, 1)
    assert reviewed.state == "relearning"


@pytest.mark.parametrize("rating", [2, 3, 4])
def test_pass_ratings_land_in_review(rating):
    card = _seasoned_card()
    reviewed = fsrs_engine.review_card(card, rating)
    assert reviewed.state == "review"


@pytest.mark.parametrize("rating", [1, 2, 3, 4])
def test_stability_and_difficulty_stay_in_bounds(rating):
    card = _seasoned_card(stability=200.0, difficulty=9.5)
    reviewed = fsrs_engine.review_card(card, rating)
    assert 0.01 <= reviewed.stability <= 36500.0
    assert 1.0 <= reviewed.difficulty <= 10.0
    assert 0.0 <= reviewed.retrievability <= 1.0
    # scheduled interval mirrors the new stability
    assert reviewed.scheduled_days == pytest.approx(reviewed.stability)


def test_difficulty_clamped_at_upper_bound():
    card = _seasoned_card(difficulty=10.0)
    # again adds w[4]=+1 to difficulty in the default weights -> must clamp at 10
    reviewed = fsrs_engine.review_card(card, 1)
    assert reviewed.difficulty <= 10.0


# --------------------------------------------------------------------------- #
# Directional & monotonic behavior (sane weights)
# --------------------------------------------------------------------------- #
def test_again_shortens_and_easy_lengthens_relative_to_good():
    engine = FSRS5Engine(weights=SANE_WEIGHTS)
    base = _seasoned_card(stability=10.0, difficulty=5.0)

    again = engine.review_card(base, 1)
    hard = engine.review_card(base, 2)
    good = engine.review_card(base, 3)
    easy = engine.review_card(base, 4)

    # again reduces stability below the prior value (short next review)
    assert again.stability < base.stability
    # easy grows stability well beyond good, which beats hard
    assert easy.stability > good.stability > hard.stability
    # and the scheduled interval tracks stability
    assert again.scheduled_days < good.scheduled_days < easy.scheduled_days


def test_consecutive_good_reviews_grow_intervals_monotonically():
    engine = FSRS5Engine(weights=SANE_WEIGHTS)
    card = FSRS5Card(
        card_id="c", stability=1.0, difficulty=5.0, retrievability=0.9,
        state="review", elapsed_days=1.0, scheduled_days=1.0, reps=1,
    )
    intervals = []
    for _ in range(5):
        card = engine.review_card(card, 3)
        intervals.append(card.scheduled_days)
        card.elapsed_days = card.scheduled_days  # simulate reviewing when due

    assert intervals == sorted(intervals)
    assert all(b > a for a, b in zip(intervals, intervals[1:]))


def test_easy_beats_again_in_stability():
    engine = FSRS5Engine(weights=SANE_WEIGHTS)
    base = _seasoned_card()
    assert engine.review_card(base, 4).stability > engine.review_card(base, 1).stability


def test_reps_increment_on_every_review():
    engine = FSRS5Engine(weights=SANE_WEIGHTS)
    card = fsrs_engine.create_card("c")
    for expected in range(1, 4):
        card = engine.review_card(card, 3)
        assert card.reps == expected
