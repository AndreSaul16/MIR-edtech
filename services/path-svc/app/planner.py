"""
Learning-path planning — pure, testable functions (no DB, no IO).

A *module* is a dict-like with at least:
    {"id": str, "prerequisites": list[str], "estimated_minutes": int,
     "concept_tags": list[str], "order_index": int}

The planner offers:
  * ``topological_order`` — dependency-respecting ordering of modules.
  * ``available_modules`` — modules whose prerequisites are all satisfied.
  * ``generate_study_plan`` — a weekly plan that schedules unlocked modules
    into weekly time buckets, prioritising modules that address the user's
    largest knowledge gaps.
"""
from __future__ import annotations

from collections import defaultdict, deque
from typing import Iterable, Mapping, Sequence


class PrerequisiteCycleError(ValueError):
    """Raised when the module prerequisite graph contains a cycle."""


def topological_order(modules: Sequence[Mapping]) -> list[str]:
    """
    Kahn's algorithm. Returns module ids ordered so that every prerequisite
    appears before the module that depends on it. Ties break by
    ``order_index`` then ``id`` for determinism. Prerequisites referencing
    unknown modules are ignored. Raises ``PrerequisiteCycleError`` on a cycle.
    """
    ids = {m["id"] for m in modules}
    meta = {m["id"]: m for m in modules}
    # edge prereq -> module; indegree counts only known prerequisites.
    dependents: dict[str, list[str]] = defaultdict(list)
    indegree: dict[str, int] = {mid: 0 for mid in ids}
    for m in modules:
        for pre in m.get("prerequisites", []) or []:
            if pre in ids:
                dependents[pre].append(m["id"])
                indegree[m["id"]] += 1

    def sort_key(mid: str) -> tuple:
        mm = meta[mid]
        return (mm.get("order_index", 0), mid)

    ready = deque(sorted((mid for mid in ids if indegree[mid] == 0), key=sort_key))
    order: list[str] = []
    while ready:
        cur = ready.popleft()
        order.append(cur)
        newly_ready = []
        for dep in dependents[cur]:
            indegree[dep] -= 1
            if indegree[dep] == 0:
                newly_ready.append(dep)
        for dep in sorted(newly_ready, key=sort_key):
            ready.append(dep)

    if len(order) != len(ids):
        remaining = ids - set(order)
        raise PrerequisiteCycleError(
            f"Prerequisite cycle among modules: {sorted(remaining)}"
        )
    return order


def available_modules(
    modules: Sequence[Mapping],
    completed: Iterable[str],
) -> list[str]:
    """Module ids whose prerequisites are all in ``completed`` and that are not
    themselves completed. Preserves topological order."""
    done = set(completed)
    order = topological_order(modules)
    meta = {m["id"]: m for m in modules}
    result = []
    for mid in order:
        if mid in done:
            continue
        prereqs = [p for p in (meta[mid].get("prerequisites") or []) if p in meta]
        if all(p in done for p in prereqs):
            result.append(mid)
    return result


def generate_study_plan(
    modules: Sequence[Mapping],
    completed: Iterable[str],
    gaps: Mapping[str, float] | None = None,
    minutes_per_week: int = 300,
    weeks: int = 4,
) -> list[dict]:
    """
    Build a weekly study plan.

    Modules are first restricted to those unlocked (prereqs satisfied) and, as
    modules get scheduled, later modules whose prereqs are met by the plan
    become eligible too — so the whole reachable path is scheduled in
    dependency order. Within what is unlocked at each step, modules addressing
    larger knowledge gaps (by max concept-tag gap) are scheduled first.

    Returns a list of ``weeks`` buckets:
        {"week": int, "modules": [module_id, ...], "total_minutes": int}
    """
    gaps = gaps or {}
    meta = {m["id"]: m for m in modules}
    order = topological_order(modules)  # validates acyclicity
    order_pos = {mid: i for i, mid in enumerate(order)}
    done = set(completed)

    def gap_priority(mid: str) -> float:
        tags = meta[mid].get("concept_tags") or []
        return max((gaps.get(t, 0.0) for t in tags), default=0.0)

    remaining = {mid for mid in meta if mid not in done}
    plan: list[dict] = []

    for w in range(1, weeks + 1):
        bucket: list[str] = []
        used = 0
        progressed = True
        while progressed:
            progressed = False
            # eligible = prereqs satisfied by original completed + everything
            # already placed into the plan so far.
            placed = done | {mid for b in plan for mid in b["modules"]} | set(bucket)
            eligible = [
                mid for mid in remaining
                if mid not in placed
                and all(
                    p in placed
                    for p in (meta[mid].get("prerequisites") or [])
                    if p in meta
                )
            ]
            if not eligible:
                break
            # highest gap first, then topological position for stability.
            eligible.sort(key=lambda m: (-gap_priority(m), order_pos[m]))
            for mid in eligible:
                cost = meta[mid].get("estimated_minutes", 60)
                if used + cost <= minutes_per_week or not bucket:
                    bucket.append(mid)
                    used += cost
                    progressed = True
                    break  # recompute eligibility (unlocks dependents)
        plan.append({"week": w, "modules": bucket, "total_minutes": used})

    return plan
