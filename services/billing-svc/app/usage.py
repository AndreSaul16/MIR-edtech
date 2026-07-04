"""Pure free-tier usage/limit calculation (no DB, easily unit-testable)."""

PREMIUM_UNLIMITED = 999999


def compute_usage(user_id: str, questions_used: int, questions_limit: int, status: str) -> dict:
    """Compute usage stats against the (free-tier) limit.

    Premium accounts (questions_limit == PREMIUM_UNLIMITED) report unlimited
    remaining (None) and are never marked as exceeded.
    """
    is_unlimited = questions_limit >= PREMIUM_UNLIMITED
    return {
        "user_id": user_id,
        "questions_used": questions_used,
        "questions_limit": questions_limit,
        "remaining": None if is_unlimited else questions_limit - questions_used,
        "is_exceeded": (not is_unlimited) and questions_used >= questions_limit,
        "subscription_status": status,
    }
