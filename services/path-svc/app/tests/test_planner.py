"""Unit tests for the pure learning-path planner."""
import pytest

from app.planner import (
    PrerequisiteCycleError,
    available_modules,
    generate_study_plan,
    topological_order,
)


def _mod(mid, prereqs=None, minutes=60, tags=None, order=0):
    return {
        "id": mid,
        "prerequisites": prereqs or [],
        "estimated_minutes": minutes,
        "concept_tags": tags or [],
        "order_index": order,
    }


# --- topological order -----------------------------------------------------
def test_topo_respects_prerequisites():
    mods = [
        _mod("c", ["b"]),
        _mod("b", ["a"]),
        _mod("a"),
    ]
    order = topological_order(mods)
    assert order.index("a") < order.index("b") < order.index("c")


def test_topo_diamond_dependency():
    #   a -> b, a -> c, b&c -> d
    mods = [_mod("a"), _mod("b", ["a"]), _mod("c", ["a"]), _mod("d", ["b", "c"])]
    order = topological_order(mods)
    assert order[0] == "a"
    assert order[-1] == "d"
    assert order.index("b") < order.index("d")
    assert order.index("c") < order.index("d")


def test_topo_tie_break_by_order_index():
    mods = [_mod("y", order=2), _mod("x", order=1), _mod("z", order=0)]
    assert topological_order(mods) == ["z", "x", "y"]


def test_topo_ignores_unknown_prerequisites():
    mods = [_mod("a", ["ghost"]), _mod("b", ["a"])]
    assert topological_order(mods) == ["a", "b"]


def test_topo_detects_cycle():
    mods = [_mod("a", ["b"]), _mod("b", ["a"])]
    with pytest.raises(PrerequisiteCycleError):
        topological_order(mods)


# --- available modules -----------------------------------------------------
def test_available_modules_unlocks_progressively():
    mods = [_mod("a"), _mod("b", ["a"]), _mod("c", ["b"])]
    assert available_modules(mods, completed=[]) == ["a"]
    assert available_modules(mods, completed=["a"]) == ["b"]
    assert available_modules(mods, completed=["a", "b"]) == ["c"]
    assert available_modules(mods, completed=["a", "b", "c"]) == []


# --- study plan ------------------------------------------------------------
def test_study_plan_orders_by_dependency_across_weeks():
    mods = [
        _mod("a", minutes=200),
        _mod("b", ["a"], minutes=200),
        _mod("c", ["b"], minutes=200),
    ]
    plan = generate_study_plan(mods, completed=[], minutes_per_week=200, weeks=3)
    scheduled = [m for wk in plan for m in wk["modules"]]
    assert scheduled == ["a", "b", "c"]
    # each 200-minute module fills exactly one week
    assert [wk["modules"] for wk in plan] == [["a"], ["b"], ["c"]]


def test_study_plan_prioritises_high_gap_modules():
    # Two independent, unlocked modules; only one week with room for one.
    mods = [
        _mod("low", minutes=180, tags=["easy"]),
        _mod("high", minutes=180, tags=["urgent"]),
    ]
    gaps = {"urgent": 0.9, "easy": 0.1}
    plan = generate_study_plan(mods, completed=[], gaps=gaps, minutes_per_week=180, weeks=1)
    assert plan[0]["modules"] == ["high"]


def test_study_plan_skips_completed_and_respects_capacity():
    mods = [
        _mod("done", minutes=100),
        _mod("a", minutes=100),
        _mod("b", minutes=100),
        _mod("c", minutes=100),
    ]
    plan = generate_study_plan(mods, completed=["done"], minutes_per_week=200, weeks=2)
    scheduled = [m for wk in plan for m in wk["modules"]]
    assert "done" not in scheduled
    assert set(scheduled) == {"a", "b", "c"}
    # 200 min/week, 100 each -> 2 modules week 1, 1 module week 2
    assert plan[0]["total_minutes"] == 200
    assert len(plan[0]["modules"]) == 2


def test_study_plan_empty_when_all_done():
    mods = [_mod("a"), _mod("b", ["a"])]
    plan = generate_study_plan(mods, completed=["a", "b"], weeks=2)
    assert all(wk["modules"] == [] for wk in plan)
