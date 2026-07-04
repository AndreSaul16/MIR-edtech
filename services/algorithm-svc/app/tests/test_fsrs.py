"""
Tests de FSRS-5 (app/spaced_repetition.py) validados contra el ALGORITMO REAL.

El servicio delega en `py-fsrs` (>=5), que expone `Scheduler` y `DEFAULT_PARAMETERS`
(los 19 pesos canónicos de FSRS-5). Estos tests fijan valores esperados del
algoritmo real, no de un fallback de juguete:

  - La estabilidad inicial tras la primera revisión es exactamente w[rating-1]
    (ancla canónica de FSRS-5).
  - Orden de dificultad inicial: again > good > easy.
  - El estado transiciona como en FSRS real (learning/review/relearning).
  - Revisiones "good" sucesivas hacen crecer estabilidad e intervalos.
"""
from datetime import datetime, timezone

import pytest

from app.spaced_repetition import (
    FSRS5Card,
    FSRS5Engine,
    FSRS5_DEFAULT_WEIGHTS,
    calculate_quality,
    fsrs_engine,
    _HAS_FSRS_LIB,
)

T0 = datetime(2026, 1, 1, tzinfo=timezone.utc)


# --------------------------------------------------------------------------- #
# La librería real está instalada y con los 19 pesos canónicos
# --------------------------------------------------------------------------- #
def test_real_fsrs_library_is_active():
    assert _HAS_FSRS_LIB is True
    assert fsrs_engine._scheduler is not None


def test_default_weights_are_the_19_canonical_fsrs5():
    assert len(FSRS5_DEFAULT_WEIGHTS) == 19
    # Ancla canónica FSRS-5 (open-spaced-repetition DEFAULT_PARAMETERS).
    assert FSRS5_DEFAULT_WEIGHTS[0] == pytest.approx(0.40255)
    assert FSRS5_DEFAULT_WEIGHTS[3] == pytest.approx(15.69105)
    assert FSRS5_DEFAULT_WEIGHTS[18] == pytest.approx(0.6621)


# --------------------------------------------------------------------------- #
# Estabilidad inicial = w[rating-1] (comportamiento del algoritmo real)
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("rating,idx", [(1, 0), (2, 1), (3, 2), (4, 3)])
def test_initial_stability_equals_canonical_weight(rating, idx):
    card = fsrs_engine.create_card("c")
    reviewed = fsrs_engine.review_card(card, rating, now=T0)
    assert reviewed.stability == pytest.approx(FSRS5_DEFAULT_WEIGHTS[idx], rel=1e-4)
    assert reviewed.reps == 1
    assert reviewed.last_review is not None
    assert reviewed.next_review is not None


def test_initial_difficulty_ordering_again_gt_good_gt_easy():
    again = fsrs_engine.review_card(fsrs_engine.create_card("c"), 1, now=T0)
    good = fsrs_engine.review_card(fsrs_engine.create_card("c"), 3, now=T0)
    easy = fsrs_engine.review_card(fsrs_engine.create_card("c"), 4, now=T0)
    assert again.difficulty > good.difficulty > easy.difficulty
    for c in (again, good, easy):
        assert 1.0 <= c.difficulty <= 10.0


# --------------------------------------------------------------------------- #
# Transiciones de estado del algoritmo real
# --------------------------------------------------------------------------- #
def test_new_easy_promotes_to_review():
    # Con los pasos de aprendizaje por defecto, un "easy" desde nueva salta a review.
    reviewed = fsrs_engine.review_card(fsrs_engine.create_card("c"), 4, now=T0)
    assert reviewed.state == "review"
    assert reviewed.scheduled_days > 1.0


def test_new_again_stays_in_learning():
    reviewed = fsrs_engine.review_card(fsrs_engine.create_card("c"), 1, now=T0)
    assert reviewed.state == "learning"


def _to_review_card(engine: FSRS5Engine) -> FSRS5Card:
    """Lleva una tarjeta hasta el estado 'review' con un easy inicial."""
    return engine.review_card(engine.create_card("c"), 4, now=T0)


def test_again_on_review_card_moves_to_relearning():
    engine = FSRS5Engine()
    card = _to_review_card(engine)
    when = datetime.fromisoformat(card.next_review)
    relearn = engine.review_card(card, 1, when)
    assert relearn.state == "relearning"


@pytest.mark.parametrize("rating", [2, 3, 4])
def test_pass_ratings_keep_review_card_in_review(rating):
    engine = FSRS5Engine()
    card = _to_review_card(engine)
    when = datetime.fromisoformat(card.next_review)
    reviewed = engine.review_card(card, rating, when)
    assert reviewed.state == "review"


# --------------------------------------------------------------------------- #
# Crecimiento monótono de estabilidad e intervalos con "good" sucesivos
# --------------------------------------------------------------------------- #
def test_consecutive_good_reviews_grow_stability_and_intervals():
    engine = FSRS5Engine()
    card = _to_review_card(engine)
    stabilities, intervals = [], []
    for _ in range(4):
        when = datetime.fromisoformat(card.next_review)
        card = engine.review_card(card, 3, when)
        stabilities.append(card.stability)
        intervals.append(card.scheduled_days)
    assert stabilities == sorted(stabilities)
    assert all(b > a for a, b in zip(stabilities, stabilities[1:]))
    assert all(b > a for a, b in zip(intervals, intervals[1:]))


def test_again_shortens_stability_vs_good_on_same_card():
    engine = FSRS5Engine()
    card = _to_review_card(engine)
    when = datetime.fromisoformat(card.next_review)
    again = engine.review_card(card, 1, when)
    good = engine.review_card(card, 3, when)
    easy = engine.review_card(card, 4, when)
    assert easy.stability > good.stability > again.stability


# --------------------------------------------------------------------------- #
# Invariantes estructurales
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("rating", [1, 2, 3, 4])
def test_state_variables_stay_in_bounds(rating):
    engine = FSRS5Engine()
    card = _to_review_card(engine)
    when = datetime.fromisoformat(card.next_review)
    reviewed = engine.review_card(card, rating, when)
    assert 0.01 <= reviewed.stability <= 36500.0
    assert 1.0 <= reviewed.difficulty <= 10.0
    assert 0.0 <= reviewed.retrievability <= 1.0


def test_retrievability_near_desired_retention_when_reviewed_at_due():
    # Al revisar justo en la fecha "due", R debe rondar la retención deseada (0.9).
    engine = FSRS5Engine(desired_retention=0.9)
    card = _to_review_card(engine)
    for _ in range(3):
        when = datetime.fromisoformat(card.next_review)
        card = engine.review_card(card, 3, when)
    assert 0.80 <= card.retrievability <= 0.95


def test_new_card_defaults():
    card = fsrs_engine.create_card("card-1")
    assert card.state == "new"
    assert card.stability == 0.0
    assert card.reps == 0


def test_reps_increment_on_every_review():
    engine = FSRS5Engine()
    card = fsrs_engine.create_card("c")
    when = T0
    for expected in range(1, 4):
        card = engine.review_card(card, 3, when)
        when = datetime.fromisoformat(card.next_review)
        assert card.reps == expected


# --------------------------------------------------------------------------- #
# calculate_quality: correctness + tiempo de respuesta -> rating 1..4
# --------------------------------------------------------------------------- #
def test_calculate_quality_incorrect_is_again():
    assert calculate_quality(False, 3000) == 1
    assert calculate_quality(False, 15000) == 1


@pytest.mark.parametrize(
    "response_time_ms,expected",
    [
        (5000, 4), (10000, 4), (15000, 3), (20000, 3),
        (30000, 2), (50000, 2), (60000, 1),
    ],
)
def test_calculate_quality_correct_time_mapping(response_time_ms, expected):
    assert calculate_quality(True, response_time_ms, expected_time_ms=15000) == expected


def test_calculate_quality_clamps_tiny_response_time():
    assert calculate_quality(True, 0) == 4
    assert calculate_quality(True, 50) == 4
