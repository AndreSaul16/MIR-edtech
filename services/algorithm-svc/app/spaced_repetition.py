"""
FSRS-5 Spaced Repetition — adaptador sobre `py-fsrs` (real, no placeholder).

Free Spaced Repetition Scheduler v5, modelo entrenable de 19 parámetros.

FSRS-5 usa tres variables de estado:
  - Stability (S): cuánto dura la memoria (días).
  - Difficulty (D): dificultad inherente del material (1-10).
  - Retrievability (R): probabilidad de recuerdo en un instante dado [0, 1].

Ratings (escala 1-4):
  1 = again (lapso completo)
  2 = hard  (recordado con esfuerzo notable)
  3 = good  (recordado con esfuerzo aceptable)
  4 = easy  (recordado sin esfuerzo)

La API instalada de `py-fsrs` (>=5) expone la clase ``Scheduler`` y la constante
``DEFAULT_PARAMETERS`` con los 19 pesos canónicos de FSRS-5. Este módulo delega
en esa librería para la programación real y expone una interfaz estable
(``FSRS5Card`` / ``FSRS5Engine``) para el resto del servicio. Si la librería no
estuviera disponible, cae a una implementación pura mínima (``_review_pure``).
"""
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel

try:
    from fsrs import Scheduler, Card, Rating, State, DEFAULT_PARAMETERS
    _HAS_FSRS_LIB = True
except ImportError:  # pragma: no cover - la librería está fijada en requirements
    _HAS_FSRS_LIB = False
    DEFAULT_PARAMETERS = None

# 19 pesos canónicos por defecto de FSRS-5 (open-spaced-repetition).
# Si la librería está instalada usamos su constante para no divergir jamás.
FSRS5_DEFAULT_WEIGHTS = tuple(DEFAULT_PARAMETERS) if _HAS_FSRS_LIB else (
    0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046,
    1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315,
    2.9898, 0.51655, 0.6621,
)

# Curva de olvido FSRS-5: R(t) = (1 + FACTOR * t/S) ** DECAY
_DECAY = -0.5
_FACTOR = 19.0 / 81.0


class FSRS5Card(BaseModel):
    """Estado serializable de una tarjeta FSRS-5."""
    card_id: str | None = None
    stability: float = 0.0       # S — estabilidad de memoria en días
    difficulty: float = 1.0      # D — dificultad inherente (1-10)
    retrievability: float = 1.0  # R — probabilidad de recuerdo [0, 1]
    state: str = "new"           # new | learning | review | relearning
    step: int = 0                # paso de aprendizaje/reaprendizaje interno de FSRS
    elapsed_days: float = 0.0    # días desde la última revisión
    scheduled_days: float = 0.0  # días hasta la próxima revisión
    last_review: str | None = None  # ISO datetime de la última revisión
    next_review: str | None = None  # ISO datetime de la próxima revisión
    reps: int = 0                # nº total de revisiones


_STATE_TO_STR = {}
_STR_TO_STATE = {}
if _HAS_FSRS_LIB:
    _STATE_TO_STR = {
        State.Learning: "learning",
        State.Review: "review",
        State.Relearning: "relearning",
    }
    _STR_TO_STATE = {v: k for k, v in _STATE_TO_STR.items()}
    _RATING_MAP = {1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy}


def _forgetting_curve(elapsed_days: float, stability: float) -> float:
    """R en el instante de la revisión (pre-actualización)."""
    if stability <= 0 or elapsed_days <= 0:
        return 1.0
    r = (1.0 + _FACTOR * elapsed_days / stability) ** _DECAY
    return max(0.0, min(1.0, r))


class FSRS5Engine:
    """Motor de programación FSRS-5 basado en ``py-fsrs``."""

    def __init__(self, weights: tuple[float, ...] | None = None,
                 desired_retention: float = 0.9):
        self.weights = tuple(weights) if weights is not None else FSRS5_DEFAULT_WEIGHTS
        self.desired_retention = desired_retention
        if _HAS_FSRS_LIB:
            self._scheduler = Scheduler(
                parameters=self.weights,
                desired_retention=desired_retention,
            )
        else:  # pragma: no cover
            self._scheduler = None

    # -- compat con el código previo (rutas dependen de `_fsrs`) -------------
    @property
    def _fsrs(self):  # pragma: no cover - shim de compatibilidad
        return self._scheduler

    def create_card(self, card_id: str | None = None) -> FSRS5Card:
        """Crea una tarjeta nueva en estado 'new'."""
        now = datetime.now(timezone.utc).isoformat()
        return FSRS5Card(
            card_id=card_id, stability=0.0, difficulty=1.0, retrievability=1.0,
            state="new", step=0, elapsed_days=0.0, scheduled_days=0.0,
            last_review=None, next_review=now, reps=0,
        )

    def review_card(self, card: FSRS5Card, rating: int,
                    now: datetime | None = None) -> FSRS5Card:
        """Programa la próxima revisión con FSRS-5. rating: 1..4."""
        now = now or datetime.now(timezone.utc)
        rating = min(max(int(rating), 1), 4)
        if _HAS_FSRS_LIB:
            return self._review_native(card, rating, now)
        return self._review_pure(card, rating, now)  # pragma: no cover

    def _review_native(self, card: FSRS5Card, rating: int, now: datetime) -> FSRS5Card:
        # Reconstruye la Card de la librería a partir del estado persistido.
        if card.state == "new" or not card.last_review:
            fcard = Card()  # nueva: Learning, step 0, S/D sin inicializar
            elapsed = 0.0
            prev_stability = 0.0
        else:
            last = datetime.fromisoformat(card.last_review)
            if last.tzinfo is None:
                last = last.replace(tzinfo=timezone.utc)
            due = datetime.fromisoformat(card.next_review) if card.next_review else now
            if due.tzinfo is None:
                due = due.replace(tzinfo=timezone.utc)
            fcard = Card(
                card_id=None,
                state=_STR_TO_STATE.get(card.state, State.Review),
                step=card.step,
                stability=card.stability or None,
                difficulty=card.difficulty or None,
                due=due,
                last_review=last,
            )
            elapsed = max(0.0, (now - last).total_seconds() / 86400.0)
            prev_stability = card.stability

        r_at_review = _forgetting_curve(elapsed, prev_stability)

        updated, _log = self._scheduler.review_card(
            fcard, _RATING_MAP[rating], review_datetime=now
        )

        scheduled_days = max(0.0, (updated.due - now).total_seconds() / 86400.0)
        return FSRS5Card(
            card_id=card.card_id,
            stability=float(updated.stability or 0.0),
            difficulty=float(updated.difficulty or 0.0),
            retrievability=r_at_review,
            state=_STATE_TO_STR.get(updated.state, "review"),
            step=updated.step or 0,
            elapsed_days=0.0,
            scheduled_days=scheduled_days,
            last_review=now.isoformat(),
            next_review=updated.due.isoformat(),
            reps=card.reps + 1,
        )

    def _review_pure(self, card: FSRS5Card, rating: int, now: datetime) -> FSRS5Card:  # pragma: no cover
        """Fallback puro mínimo si `py-fsrs` no está instalado."""
        w = self.weights
        r = _forgetting_curve(card.elapsed_days, card.stability)
        if card.state == "new" or card.stability <= 0:
            # Estabilidad inicial = w[rating-1]
            new_stability = w[min(rating - 1, 3)]
            new_difficulty = max(1.0, min(10.0, w[4] - (rating - 3) * w[5]))
            new_state = "learning" if rating < 3 else "review"
        else:
            base = {1: w[11], 2: 0.9, 3: 1.4, 4: 2.6}[rating]
            new_stability = card.stability * base
            delta = {1: +1.2, 2: +0.6, 3: 0.0, 4: -0.6}[rating]
            new_difficulty = max(1.0, min(10.0, card.difficulty + delta))
            new_state = "relearning" if rating == 1 else "review"
        new_stability = max(0.01, min(36500.0, new_stability))
        next_review_dt = now + timedelta(days=new_stability)
        return FSRS5Card(
            card_id=card.card_id, stability=new_stability, difficulty=new_difficulty,
            retrievability=r, state=new_state, step=0, elapsed_days=0.0,
            scheduled_days=new_stability, last_review=now.isoformat(),
            next_review=next_review_dt.isoformat(), reps=card.reps + 1,
        )


# Instancia global del motor (19 pesos canónicos FSRS-5).
fsrs_engine = FSRS5Engine()


def calculate_quality(correct: bool, response_time_ms: int, expected_time_ms: int = 15000) -> int:
    """Mapea corrección + tiempo de respuesta a un rating FSRS-5 (1-4)."""
    if not correct:
        return 1  # again
    ratio = expected_time_ms / max(response_time_ms, 100)
    if ratio >= 1.5:
        return 4  # easy
    elif ratio >= 0.75:
        return 3  # good
    elif ratio >= 0.3:
        return 2  # hard
    else:
        return 1  # again
