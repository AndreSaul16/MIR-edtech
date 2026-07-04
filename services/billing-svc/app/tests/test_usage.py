"""Pure free-tier usage calculation tests (no DB)."""
from app.usage import compute_usage, PREMIUM_UNLIMITED


def test_free_tier_within_limit():
    u = compute_usage("u1", questions_used=10, questions_limit=50, status="free")
    assert u["remaining"] == 40
    assert u["is_exceeded"] is False
    assert u["subscription_status"] == "free"


def test_free_tier_at_limit_is_exceeded():
    u = compute_usage("u1", questions_used=50, questions_limit=50, status="free")
    assert u["remaining"] == 0
    assert u["is_exceeded"] is True


def test_free_tier_over_limit():
    u = compute_usage("u1", questions_used=60, questions_limit=50, status="free")
    assert u["is_exceeded"] is True
    assert u["remaining"] == -10  # preserves original contract (may go negative)


def test_premium_is_unlimited():
    u = compute_usage("u1", questions_used=10_000, questions_limit=PREMIUM_UNLIMITED, status="premium")
    assert u["remaining"] is None
    assert u["is_exceeded"] is False
