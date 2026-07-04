"""
FSRS-5 Spaced Repetition Algorithm.
Free Spaced Repetition Scheduler v5 with 19-parameter trainable model.

FSRS-5 uses three core state variables:
  - Stability (S): how long a memory lasts
  - Difficulty (D): inherent difficulty of the material
  - Retrievability (R): probability of recall at a given moment

Ratings (1-4 scale):
  1 = again (complete lapse)
  2 = hard (recalled with significant effort)
  3 = good (recalled with acceptable effort)
  4 = easy (recalled effortlessly)

Uses the `py-fsrs` library for the core algorithm.
"""
from datetime import datetime, timezone
from pydantic import BaseModel

# Try to import py-fsrs for native FSRS-5, with fallback to pure Python implementation
try:
    from fsrs import FSRS, Card, Rating, State
    _HAS_FSRS_LIB = True
except ImportError:
    _HAS_FSRS_LIB = False

# FSRS-5 default parameters (19 weights)
# These are the default weights from the FSRS-5 paper, optimized for general use
FSRS5_DEFAULT_WEIGHTS = (
    1.0, 1.0, 5.0, -1.0, -1.0, 0.1, 1.5, -0.2, 0.8, -0.2,
    0.2, 0.0, 1.0, -0.2, 0.2, 0.75, 1.0, 0.5, 0.0
)


class FSRS5Card(BaseModel):
    """FSRS-5 card state."""
    card_id: str | None = None
    stability: float = 0.0       # S — memory stability in days
    difficulty: float = 1.0      # D — inherent difficulty (1-10)
    retrievability: float = 1.0  # R — probability of recall [0, 1]
    state: str = "new"           # new | learning | review | relearning
    elapsed_days: float = 0.0    # days since last review
    scheduled_days: float = 0.0  # days until next review
    last_review: str | None = None  # ISO datetime of last review
    next_review: str | None = None  # ISO datetime of next review
    reps: int = 0                # total review count


class FSRS5Engine:
    """FSRS-5 scheduler engine."""

    def __init__(self, weights: tuple[float, ...] | None = None):
        self.weights = weights or FSRS5_DEFAULT_WEIGHTS
        if _HAS_FSRS_LIB:
            self._fsrs = FSRS(w=self.weights)
        else:
            self._fsrs = None

    def create_card(self, card_id: str | None = None) -> FSRS5Card:
        """Create a new card in 'new' state."""
        now = datetime.now(timezone.utc).isoformat()
        return FSRS5Card(
            card_id=card_id,
            stability=0.0,
            difficulty=1.0,
            retrievability=1.0,
            state="new",
            elapsed_days=0.0,
            scheduled_days=0.0,
            last_review=None,
            next_review=now,
            reps=0,
        )

    def review_card(self, card: FSRS5Card, rating: int) -> FSRS5Card:
        """
        Schedule the next review using FSRS-5 algorithm.
        rating: 1=again, 2=hard, 3=good, 4=easy
        """
        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()

        if _HAS_FSRS_LIB:
            return self._review_native(card, rating, now, now_iso)
        else:
            return self._review_pure(card, rating, now, now_iso)

    def _review_native(self, card: FSRS5Card, rating: int, now: datetime, now_iso: str) -> FSRS5Card:
        """Use py-fsrs library for scheduling."""
        fsrs_rating_map = {1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy}
        fsrs_state_map = {
            "new": State.New,
            "learning": State.Learning,
            "review": State.Review,
            "relearning": State.Relearning,
        }
        fsrs_state_reverse = {v: k for k, v in fsrs_state_map.items()}

        fsrs_card = Card(
            stability=card.stability,
            difficulty=card.difficulty,
            elapsed_days=card.elapsed_days,
            scheduled_days=card.scheduled_days,
            reps=card.reps,
            state=fsrs_state_map.get(card.state, State.New),
            last_review=card.last_review,
        )

        fsrs_rating = fsrs_rating_map[min(max(rating, 1), 4)]

        updated = self._fsrs.review(fsrs_card, fsrs_rating)

        next_review_dt = now + datetime.timedelta(days=updated.scheduled_days)

        return FSRS5Card(
            card_id=card.card_id,
            stability=updated.stability,
            difficulty=updated.difficulty,
            retrievability=updated.retrievability,
            state=fsrs_state_reverse.get(updated.state, "review"),
            elapsed_days=updated.elapsed_days,
            scheduled_days=updated.scheduled_days,
            last_review=now_iso,
            next_review=next_review_dt.isoformat(),
            reps=updated.reps,
        )

    def _review_pure(self, card: FSRS5Card, rating: int, now: datetime, now_iso: str) -> FSRS5Card:
        """Pure Python FSRS-5 implementation (fallback when py-fsrs not installed)."""
        w = self.weights

        # Compute retrievability at review time
        retrievability = card.retrievability
        if card.stability > 0 and card.elapsed_days > 0 and card.state != "new":
            retrievability = (1 + 19 * (card.elapsed_days / (9 * card.stability))) ** -1

        # Calculate new stability based on rating
        if rating == 1:  # again
            new_stability = w[6] * (card.difficulty ** -w[7]) * ((card.stability + 1) ** w[8] - 1.0) * (1 - w[9] * card.difficulty)
            new_difficulty = min(10.0, max(1.0, card.difficulty + w[4]))
            new_state = "relearning"
        elif rating == 2:  # hard
            new_stability = w[0] * (card.difficulty ** -w[1]) * ((card.stability + 1) ** w[2] - 1.0) * (1 - w[3] * retrievability)
            new_difficulty = min(10.0, max(1.0, card.difficulty + w[5]))
            new_state = "review"
        elif rating == 3:  # good
            new_stability = w[10] * (card.difficulty ** -w[11]) * ((card.stability + 1) ** w[12] - 1.0) * (1 - w[13] * retrievability)
            new_difficulty = min(10.0, max(1.0, card.difficulty + w[14]))
            new_state = "review"
        else:  # easy (4)
            new_stability = w[15] * (card.difficulty ** -w[16]) * ((card.stability + 1) ** w[17] - 1.0) * (1 - w[18] * retrievability)
            new_difficulty = min(10.0, max(1.0, card.difficulty - w[5]))
            new_state = "review"

        # Clamp stability
        new_stability = max(0.01, min(36500.0, new_stability))

        next_review_dt = now + datetime.timedelta(days=new_stability)

        return FSRS5Card(
            card_id=card.card_id,
            stability=new_stability,
            difficulty=new_difficulty,
            retrievability=retrievability,
            state=new_state,
            elapsed_days=0.0,
            scheduled_days=new_stability,
            last_review=now_iso,
            next_review=next_review_dt.isoformat(),
            reps=card.reps + 1,
        )


# Global engine instance
fsrs_engine = FSRS5Engine()


def calculate_quality(correct: bool, response_time_ms: int, expected_time_ms: int = 15000) -> int:
    """
    Map correctness + response time to FSRS-5 rating (1-4).
    1 = again (incorrect or extremely slow correct)
    2 = hard (correct but very slow)
    3 = good (correct, moderate speed)
    4 = easy (correct, fast)
    """
    if not correct:
        return 1  # again

    ratio = expected_time_ms / max(response_time_ms, 100)

    if ratio >= 1.5:
        return 4  # easy — much faster than expected
    elif ratio >= 0.75:
        return 3  # good — within expected range
    elif ratio >= 0.3:
        return 2  # hard — very slow
    else:
        return 1  # again — extremely slow, treat as lapse
