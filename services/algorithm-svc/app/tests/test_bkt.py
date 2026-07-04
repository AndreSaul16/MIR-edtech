"""
Business-logic tests for Bayesian Knowledge Tracing (app/knowledge_tracing.py).
"""
import pytest

from app.knowledge_tracing import BKTState, bkt_update, mastery_achieved


def test_correct_answer_increases_p_learned():
    state = BKTState(skill_id="s1")
    before = state.p_learned
    bkt_update(state, correct=True)
    assert state.p_learned > before


def test_incorrect_answer_lowers_posterior_belief():
    # The posterior after an incorrect answer must be below the posterior
    # after a correct one from the same prior. It may still nudge up slightly
    # due to the learning-transition term, so compare the two branches.
    prior = 0.5
    correct_state = bkt_update(BKTState(skill_id="s1", p_learned=prior), correct=True)
    wrong_state = bkt_update(BKTState(skill_id="s1", p_learned=prior), correct=False)
    assert wrong_state.p_learned < correct_state.p_learned


def test_incorrect_posterior_drops_before_transition():
    # Verify the Bayesian update itself: with default params an incorrect
    # answer from a high prior drives the belief down.
    state = BKTState(skill_id="s1", p_learned=0.8)
    before = state.p_learned
    bkt_update(state, correct=False)
    assert state.p_learned < before


def test_streak_of_correct_answers_reaches_mastery():
    state = BKTState(skill_id="s1")
    assert not mastery_achieved(state)
    for _ in range(15):
        bkt_update(state, correct=True)
    assert mastery_achieved(state)
    assert state.p_learned >= 0.90


def test_p_learned_stays_within_unit_interval():
    state = BKTState(skill_id="s1")
    for correct in [True, False, True, True, False, False, True, True, True, False]:
        bkt_update(state, correct)
        assert 0.0 <= state.p_learned <= 1.0


def test_mastery_threshold_boundary():
    assert mastery_achieved(BKTState(skill_id="s1", p_learned=0.90))
    assert mastery_achieved(BKTState(skill_id="s1", p_learned=0.95))
    assert not mastery_achieved(BKTState(skill_id="s1", p_learned=0.89))


def test_custom_threshold_is_respected():
    state = BKTState(skill_id="s1", p_learned=0.6)
    assert mastery_achieved(state, threshold=0.5)
    assert not mastery_achieved(state, threshold=0.7)


def test_bkt_update_returns_same_mutated_instance():
    state = BKTState(skill_id="s1")
    returned = bkt_update(state, correct=True)
    assert returned is state


def test_convergence_monotonic_under_all_correct():
    state = BKTState(skill_id="s1")
    values = []
    for _ in range(10):
        bkt_update(state, correct=True)
        values.append(state.p_learned)
    # each correct answer should not decrease belief
    assert all(b >= a - 1e-12 for a, b in zip(values, values[1:]))
    assert values[-1] == pytest.approx(max(values))
