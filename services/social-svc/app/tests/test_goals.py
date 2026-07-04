"""Pure-logic tests for cooperative goal aggregation (ADR-010)."""
from app.goals import aggregate_goal_progress


def test_progress_is_sum_of_contributions():
    p = aggregate_goal_progress({"u1": 10, "u2": 15, "u3": 5}, target_value=100)
    assert p.current_value == 30
    assert p.target_value == 100
    assert p.percent_complete == 30.0
    assert p.completed is False
    assert p.contributor_count == 3


def test_accepts_flat_list_of_amounts():
    p = aggregate_goal_progress([10, 20, 0], target_value=50)
    assert p.current_value == 30
    assert p.contributor_count == 2  # zero contribution not counted


def test_completed_when_sum_reaches_target():
    p = aggregate_goal_progress({"u1": 60, "u2": 60}, target_value=100)
    assert p.completed is True
    assert p.percent_complete == 100.0  # capped, not 120


def test_zero_target_yields_zero_percent():
    p = aggregate_goal_progress({"u1": 5}, target_value=0)
    assert p.percent_complete == 0.0
    assert p.completed is False


def test_empty_contributions():
    p = aggregate_goal_progress({}, target_value=10)
    assert p.current_value == 0
    assert p.contributor_count == 0
    assert p.completed is False
