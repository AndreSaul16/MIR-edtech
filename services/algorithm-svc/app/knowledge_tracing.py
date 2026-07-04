"""
Bayesian Knowledge Tracing (BKT).
Estimates the probability that a student has mastered a given skill.
"""
from pydantic import BaseModel

class BKTState(BaseModel):
    skill_id: str
    p_learned: float = 0.1  # P(L₀) — initial probability of mastery
    p_guess: float = 0.15   # P(G) — probability of guess if not mastered
    p_slip: float = 0.10    # P(S) — probability of slip if mastered
    p_transit: float = 0.2  # P(T) — probability of learning during a step

def bkt_update(state: BKTState, correct: bool) -> BKTState:
    """
    Update BKT state based on a student's response.
    Returns updated state with new p_learned.
    """
    # If correct:
    # P(L|correct) = P(L) * (1 - P(S)) / (P(L) * (1 - P(S)) + (1 - P(L)) * P(G))
    # If incorrect:
    # P(L|incorrect) = P(L) * P(S) / (P(L) * P(S) + (1 - P(L)) * (1 - P(G)))
    
    if correct:
        numerator = state.p_learned * (1 - state.p_slip)
        denominator = numerator + (1 - state.p_learned) * state.p_guess
    else:
        numerator = state.p_learned * state.p_slip
        denominator = numerator + (1 - state.p_learned) * (1 - state.p_guess)
    
    p_learned_given_response = numerator / max(denominator, 0.0001)
    
    # After the trial, account for learning transition
    state.p_learned = p_learned_given_response + (1 - p_learned_given_response) * state.p_transit
    
    return state

def mastery_achieved(state: BKTState, threshold: float = 0.90) -> bool:
    return state.p_learned >= threshold
