"""
Business-logic tests for IRT 4PL (app/irt.py).

Model under test:
    P(θ) = c + (1 - d - c) / (1 + exp(-a (θ - b)))
Asymptotes: θ→-∞ -> c (guessing); θ→+∞ -> 1 - d (1 minus inattention).
"""
import random

import pytest

from app.irt import (
    IRTItem,
    irt_probability,
    information,
    select_next_item,
    update_ability,
)


# --------------------------------------------------------------------------- #
# irt_probability: asymptotes and shape
# --------------------------------------------------------------------------- #
def test_lower_asymptote_tends_to_guessing():
    item = IRTItem(item_id="x", difficulty=0.0, discrimination=1.5,
                   guessing=0.2, inattention=0.05)
    assert irt_probability(-60.0, item) == pytest.approx(0.2, abs=1e-4)


def test_upper_asymptote_tends_to_one_minus_inattention():
    item = IRTItem(item_id="x", difficulty=0.0, discrimination=1.5,
                   guessing=0.2, inattention=0.05)
    assert irt_probability(60.0, item) == pytest.approx(0.95, abs=1e-4)


def test_probability_at_difficulty_is_midpoint():
    # At θ = b, logistic = 0.5 -> P = c + (1-d-c)/2
    item = IRTItem(item_id="x", difficulty=0.5, discrimination=1.2,
                   guessing=0.2, inattention=0.1)
    expected = 0.2 + (1 - 0.1 - 0.2) / 2
    assert irt_probability(0.5, item) == pytest.approx(expected, abs=1e-9)


def test_probability_is_monotonic_increasing_in_theta():
    item = IRTItem(item_id="x", difficulty=0.0, discrimination=1.0,
                   guessing=0.25, inattention=0.02)
    thetas = [-3, -1, 0, 1, 3]
    ps = [irt_probability(t, item) for t in thetas]
    assert all(b > a for a, b in zip(ps, ps[1:]))


def test_default_item_reduces_to_3pl_when_no_inattention():
    # d = 0 default -> upper asymptote must be exactly 1.0
    item = IRTItem(item_id="x", difficulty=0.0, discrimination=1.0, guessing=0.25)
    assert irt_probability(60.0, item) == pytest.approx(1.0, abs=1e-6)
    assert irt_probability(-60.0, item) == pytest.approx(0.25, abs=1e-6)


# --------------------------------------------------------------------------- #
# information: Fisher information peaks near b, decays at extremes
# --------------------------------------------------------------------------- #
def test_information_peaks_near_difficulty():
    item = IRTItem(item_id="x", difficulty=0.5, discrimination=1.5,
                   guessing=0.0, inattention=0.0)
    peak = information(0.5, item)
    assert peak > information(-2.0, item)
    assert peak > information(3.0, item)


def test_information_decays_to_zero_at_extremes():
    item = IRTItem(item_id="x", difficulty=0.0, discrimination=1.5,
                   guessing=0.25, inattention=0.0)
    assert information(-30.0, item) == pytest.approx(0.0, abs=1e-6)
    assert information(30.0, item) == pytest.approx(0.0, abs=1e-6)
    assert information(0.0, item) > 0.1


def test_information_argmax_over_grid_is_close_to_b():
    b = 0.5
    item = IRTItem(item_id="x", difficulty=b, discrimination=1.5,
                   guessing=0.2, inattention=0.0)
    grid = [i / 10 for i in range(-40, 41)]
    argmax = max(grid, key=lambda t: information(t, item))
    assert abs(argmax - b) < 0.6


def test_higher_discrimination_gives_higher_peak_information():
    low = IRTItem(item_id="lo", difficulty=0.0, discrimination=0.8,
                  guessing=0.0, inattention=0.0)
    high = IRTItem(item_id="hi", difficulty=0.0, discrimination=2.0,
                   guessing=0.0, inattention=0.0)
    assert information(0.0, high) > information(0.0, low)


# --------------------------------------------------------------------------- #
# select_next_item: picks maximum-information item (randomesque top-5)
# --------------------------------------------------------------------------- #
def test_select_next_item_returns_none_for_empty():
    assert select_next_item([], 0.0) is None


def test_select_next_item_picks_max_information(monkeypatch):
    # Force the randomesque top-k choice to be deterministic (take the best).
    monkeypatch.setattr(random, "choice", lambda seq: seq[0])
    theta = 0.5
    items = [
        IRTItem(item_id="far_low", difficulty=-3.0, discrimination=1.0),
        IRTItem(item_id="best", difficulty=0.5, discrimination=1.8),
        IRTItem(item_id="far_high", difficulty=3.0, discrimination=1.0),
        IRTItem(item_id="mid", difficulty=1.5, discrimination=1.0),
    ]
    chosen = select_next_item(items, theta)
    best = max(items, key=lambda it: information(theta, it))
    assert chosen.item_id == best.item_id == "best"


def test_select_next_item_single_item():
    only = IRTItem(item_id="only", difficulty=0.0)
    assert select_next_item([only], 0.0).item_id == "only"


# --------------------------------------------------------------------------- #
# update_ability: moves θ toward correct/incorrect evidence + convergence
# --------------------------------------------------------------------------- #
def test_correct_answer_raises_ability_incorrect_lowers_it():
    item = IRTItem(item_id="x", difficulty=0.0, discrimination=1.5,
                   guessing=0.2, inattention=0.0)
    up = update_ability(0.0, item, correct=True)
    down = update_ability(0.0, item, correct=False)
    assert up > 0.0
    assert down < 0.0


def test_update_ability_no_change_on_saturated_probability():
    # A wildly easy item for a very able student -> p ~ 1 -> no update
    item = IRTItem(item_id="x", difficulty=-5.0, discrimination=2.0,
                   guessing=0.25, inattention=0.0)
    theta = 10.0
    assert update_ability(theta, item, correct=True) == pytest.approx(theta)


@pytest.mark.parametrize("true_theta", [-1.5, 0.0, 1.2, 2.0])
def test_ability_estimate_converges_to_true_theta(true_theta):
    errors = []
    for seed in range(6):
        rng = random.Random(seed)
        bank = [
            IRTItem(
                item_id=str(i),
                difficulty=rng.uniform(-2.5, 2.5),
                discrimination=rng.uniform(1.0, 2.0),
                guessing=0.2,
                inattention=0.0,
            )
            for i in range(80)
        ]
        theta = 0.0
        for _ in range(150):
            # deterministic max-information selection for a stable test
            item = max(bank, key=lambda it: information(theta, it))
            p = irt_probability(true_theta, item)
            correct = rng.random() < p
            theta = update_ability(theta, item, correct)
        errors.append(abs(theta - true_theta))

    assert max(errors) < 0.5
    assert sum(errors) / len(errors) < 0.35
