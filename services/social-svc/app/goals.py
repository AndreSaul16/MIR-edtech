"""Pure cooperative goal-aggregation logic (ADR-010).

Group progress is the SUM of every member's contribution. There is deliberately
NO individual ranking or leaderboard — only the group's collective advance
toward the target. Pure and unit-testable in isolation.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping, Sequence


@dataclass(frozen=True)
class GoalProgress:
    current_value: int
    target_value: int
    percent_complete: float  # 0.0 - 100.0, capped
    completed: bool
    contributor_count: int


def aggregate_goal_progress(
    contributions: Mapping[str, int] | Sequence[int],
    target_value: int,
) -> GoalProgress:
    """Aggregate member contributions into a single cooperative progress value.

    ``contributions`` may be a ``{user_id: amount}`` map or a flat list of
    amounts. Progress percentage is capped at 100%. Only positive contributions
    count toward ``contributor_count``.
    """
    if isinstance(contributions, Mapping):
        values = [int(v) for v in contributions.values()]
    else:
        values = [int(v) for v in contributions]

    current = sum(values)
    target = max(int(target_value), 0)
    percent = round(min(current / target, 1.0) * 100, 1) if target > 0 else 0.0

    return GoalProgress(
        current_value=current,
        target_value=target,
        percent_complete=percent,
        completed=target > 0 and current >= target,
        contributor_count=sum(1 for v in values if v > 0),
    )
