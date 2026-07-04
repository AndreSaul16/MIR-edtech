"""
Item Response Theory (IRT) — 4PL Model with inattention parameter.
4PL extends 3PL with an upper asymptote (d) that models inattention / careless errors.

Standard 4PL formula:
    P(θ) = d + (1 - d) * [c + (1 - c) / (1 + exp(-a * (θ - b)))]
Where:
    a = discrimination
    b = difficulty
    c = pseudo-guessing (lower asymptote)
    d = inattention (upper asymptote, 1-d = probability of careless error)

Also provides Maximum Fisher Information item selection and gradient-based ability update.
"""
import math
from pydantic import BaseModel


class IRTItem(BaseModel):
    item_id: str
    difficulty: float = 0.0         # b — difficulty: typically -3 to +3
    discrimination: float = 1.0     # a — how well item discriminates
    guessing: float = 0.25          # c — pseudo-guessing (MCQ default 1/num_options)
    inattention: float = 0.0        # d — upper asymptote (probability of careless error)


def irt_probability(theta: float, item: IRTItem) -> float:
    """
    4PL model: P(correct | θ) = d + (1 - d) * (c + (1 - c) / (1 + exp(-a * (θ - b))))
    """
    exp_arg = -item.discrimination * (theta - item.difficulty)
    logistic = 1 / (1 + math.exp(exp_arg))
    inner = item.guessing + (1 - item.guessing) * logistic
    return item.inattention + (1 - item.inattention) * inner


def information(theta: float, item: IRTItem) -> float:
    """
    Fisher information for 4PL model at ability θ.
    Derivation: I(θ) = (P'(θ))² / (P(θ) * (1 - P(θ)))
    where P'(θ) = derivative of P with respect to θ.
    """
    a = item.discrimination
    c = item.guessing
    d = item.inattention
    exp_arg = -a * (theta - item.difficulty)
    exp_val = math.exp(exp_arg)

    # P(θ) = d + (1-d) * (c + (1-c) / (1 + exp))
    logistic = 1 / (1 + exp_val)
    p = d + (1 - d) * (c + (1 - c) * logistic)

    if p <= 1e-10 or p >= 1 - 1e-10:
        return 0.0

    q = 1 - p

    # P'(θ) = (1-d) * (1-c) * a * exp(-a*(θ-b)) / (1 + exp(-a*(θ-b)))²
    #       = (1-d) * (1-c) * a * logistic * (1 - logistic)
    derivative = (1 - d) * (1 - c) * a * logistic * (1 - logistic)

    return (derivative ** 2) / (p * q)


def select_next_item(items: list[IRTItem], theta: float) -> IRTItem | None:
    """
    Select item with maximum Fisher information at current ability θ.
    Uses "randomesque-5" strategy: pick randomly from top 5 by info.
    """
    if not items:
        return None
    import random
    sorted_items = sorted(items, key=lambda item: information(theta, item), reverse=True)
    top_k = min(5, len(sorted_items))
    return random.choice(sorted_items[:top_k])


def update_ability(theta: float, item: IRTItem, correct: bool, learning_rate: float = 0.3) -> float:
    """
    Gradient-based ability update for 4PL model.
    Uses the derivative of the log-likelihood:
        θ_new = θ + α * (score - p) * ∇θ log P / |∇θ log P|

    Score: 1.0 if correct, 0.0 if incorrect.
    """
    a = item.discrimination
    c = item.guessing
    d = item.inattention
    exp_arg = -a * (theta - item.difficulty)
    exp_val = math.exp(exp_arg)
    logistic = 1 / (1 + exp_val)
    p = d + (1 - d) * (c + (1 - c) * logistic)

    if p <= 1e-10 or p >= 1 - 1e-10:
        return theta

    score = 1.0 if correct else 0.0

    # Gradient of log P(θ): P'(θ) / P(θ)
    derivative = (1 - d) * (1 - c) * a * logistic * (1 - logistic)
    gradient = derivative / p if p > 1e-10 else 0.0

    delta = learning_rate * (score - p) * gradient
    return theta + delta
