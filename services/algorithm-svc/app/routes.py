from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from app.spaced_repetition import FSRS5Card, FSRS5Engine, fsrs_engine, calculate_quality
from app.knowledge_tracing import BKTState, bkt_update, mastery_achieved
from app.irt import IRTItem, irt_probability, select_next_item, update_ability

router = APIRouter()

# In-memory stores (replace with PostgreSQL in production)
fsrs5_cards: dict[str, FSRS5Card] = {}
bkt_states: dict[str, BKTState] = {}
student_abilities: dict[str, float] = {}

class AnswerRequest(BaseModel):
    user_id: str
    skill_id: str
    item_id: str
    correct: bool
    response_time_ms: int
    item_difficulty: float = 0.0
    item_discrimination: float = 1.0
    item_guessing: float = 0.25
    item_inattention: float = 0.0

class AdaptiveResponse(BaseModel):
    message: str
    rating: int            # FSRS-5 rating (1-4)
    stability: float       # FSRS-5 stability S
    difficulty: float      # FSRS-5 difficulty D
    retrievability: float  # FSRS-5 retrievability R
    state: str             # Card state (new|learning|review|relearning)
    next_review: Optional[str] = None
    mastery_probability: float
    mastery_achieved: bool
    updated_ability: float
    recommended_ease: str

@router.post("/submit", response_model=AdaptiveResponse)
async def submit_answer(req: AnswerRequest):
    card_key = f"{req.user_id}:{req.skill_id}"
    bkt_key = f"{req.user_id}:{req.skill_id}"
    ability_key = req.user_id

    # 1. Calculate FSRS-5 rating (1-4) from correctness + speed
    rating = calculate_quality(req.correct, req.response_time_ms)

    # 2. Update FSRS-5 spaced repetition
    card = fsrs5_cards.get(card_key)
    if card is None:
        card = fsrs_engine.create_card(card_id=card_key)
    card = fsrs_engine.review_card(card, rating)
    fsrs5_cards[card_key] = card

    # 3. Update Bayesian Knowledge Tracing
    bkt = bkt_states.get(bkt_key, BKTState(skill_id=req.skill_id))
    bkt = bkt_update(bkt, req.correct)
    bkt_states[bkt_key] = bkt

    # 4. Update IRT 4PL ability estimate
    theta = student_abilities.get(ability_key, 0.0)
    item = IRTItem(
        item_id=req.item_id,
        difficulty=req.item_difficulty,
        discrimination=req.item_discrimination,
        guessing=req.item_guessing,
        inattention=req.item_inattention,
    )
    theta = update_ability(theta, item, req.correct)
    student_abilities[ability_key] = theta

    # 5. Determine ease recommendation
    if req.correct and rating >= 4:
        ease = "ready_for_harder"
    elif req.correct and rating >= 3:
        ease = "stay"
    elif rating >= 2:
        ease = "needs_review"
    else:
        ease = "needs_foundation"

    return AdaptiveResponse(
        message=f"Respuesta {'correcta' if req.correct else 'incorrecta'}. Rating FSRS-5: {rating}/4.",
        rating=rating,
        stability=round(card.stability, 4),
        difficulty=round(card.difficulty, 2),
        retrievability=round(card.retrievability, 4),
        state=card.state,
        next_review=card.next_review,
        mastery_probability=round(bkt.p_learned, 3),
        mastery_achieved=mastery_achieved(bkt),
        updated_ability=round(theta, 3),
        recommended_ease=ease,
    )

class RecommendRequest(BaseModel):
    user_id: str
    items: list[dict]  # [{item_id, difficulty, discrimination, guessing, inattention}]

@router.post("/recommend")
async def recommend_next(req: RecommendRequest):
    ability = student_abilities.get(req.user_id, 0.0)
    items = [
        IRTItem(
            item_id=i["item_id"],
            difficulty=i.get("difficulty", 0.0),
            discrimination=i.get("discrimination", 1.0),
            guessing=i.get("guessing", 0.25),
            inattention=i.get("inattention", 0.0),
        )
        for i in req.items
    ]
    next_item = select_next_item(items, ability)
    return {
        "recommended_item_id": next_item.item_id if next_item else None,
        "current_ability": round(ability, 4),
    }

@router.get("/state/{user_id}")
async def get_state(user_id: str):
    return {
        "ability": student_abilities.get(user_id, 0.0),
        "active_cards": [k for k in fsrs5_cards if k.startswith(f"{user_id}:")],
        "active_skills": [k for k in bkt_states if k.startswith(f"{user_id}:")],
    }

@router.get("/health")
async def health():
    return {"status": "ok", "service": "algorithm-svc"}
