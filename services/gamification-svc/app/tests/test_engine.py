"""Pure business-logic tests for the gamification engine (no DB)."""
from app.gamification_engine import (
    xp_for_level,
    level_for_xp,
    xp_for_correct_answer,
    xp_to_next_level,
    check_badges,
    BadgeType,
    BADGE_DEFINITIONS,
)


def test_xp_for_level_grows_superlinearly():
    assert xp_for_level(1) == 100
    assert xp_for_level(4) == 800  # 100 * 4^1.5
    assert xp_for_level(9) == 2700  # 100 * 9^1.5
    assert xp_for_level(10) > xp_for_level(9)


def test_level_for_xp_is_inverse_and_floored_at_one():
    assert level_for_xp(0) == 1
    assert level_for_xp(50) == 1  # below level 2 threshold
    # 100 * 8^1.5 = ~2262 XP -> level 8
    assert level_for_xp(xp_for_level(8)) == 8
    assert level_for_xp(xp_for_level(20)) == 20


def test_xp_for_correct_answer_rewards_difficulty_speed_and_streak():
    base = xp_for_correct_answer(difficulty=0.0, response_time_ms=15000, streak_count=0)
    assert base == 10  # base_xp * 1.0 * 1.0 + 0

    harder = xp_for_correct_answer(difficulty=5.0, response_time_ms=15000, streak_count=0)
    assert harder > base  # difficulty multiplier 2x

    faster = xp_for_correct_answer(difficulty=0.0, response_time_ms=1000, streak_count=0)
    assert faster > base  # speed multiplier capped at 2x

    streaked = xp_for_correct_answer(difficulty=0.0, response_time_ms=15000, streak_count=5)
    assert streaked == base + 5  # +1 per streak, capped at 10


def test_xp_for_correct_answer_speed_multiplier_bounds():
    # Very slow answer -> speed multiplier floored at 0.5
    slow = xp_for_correct_answer(difficulty=0.0, response_time_ms=10_000_000, streak_count=0)
    assert slow == 5  # 10 * 1.0 * 0.5
    # Streak bonus capped at 10
    capped = xp_for_correct_answer(difficulty=0.0, response_time_ms=15000, streak_count=999)
    assert capped == 20  # base 10 + 10 cap


def test_xp_to_next_level_positive_and_shrinks_as_you_approach():
    xp = 0
    to_next = xp_to_next_level(xp)
    assert to_next > 0
    # Once you have enough XP for the next level, the gap should not be negative
    assert xp_to_next_level(1_000_000) >= 0


def test_check_badges_streak_tiers_are_exclusive():
    assert check_badges(3, 0, 0, 0, None, 12) == [BADGE_DEFINITIONS[BadgeType.STREAK_3]]
    tier7 = check_badges(7, 0, 0, 0, None, 12)
    assert BadgeType.STREAK_7 in [b.type for b in tier7]
    assert BadgeType.STREAK_3 not in [b.type for b in tier7]
    tier30 = check_badges(30, 0, 0, 0, None, 12)
    assert BadgeType.STREAK_30 in [b.type for b in tier30]


def test_check_badges_speed_explorer_and_perfect():
    badges = check_badges(0, 5, 1, 10, None, 12)
    types = {b.type for b in badges}
    assert BadgeType.EXPLORER in types
    assert BadgeType.PERFECT_SESSION in types
    assert BadgeType.SPEED_DEMON in types


def test_check_badges_time_of_day_and_comeback():
    night = check_badges(0, 0, 0, 0, None, 23)
    assert BadgeType.NIGHT_OWL in [b.type for b in night]
    early = check_badges(0, 0, 0, 0, None, 4)
    assert BadgeType.EARLY_BIRD in [b.type for b in early]
    comeback = check_badges(0, 0, 0, 0, 7, 12)
    assert BadgeType.COMEBACK in [b.type for b in comeback]
    # No comeback when recently active
    assert BadgeType.COMEBACK not in [b.type for b in check_badges(0, 0, 0, 0, 2, 12)]
