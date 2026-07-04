from fastapi import APIRouter, HTTPException, Query
from datetime import datetime, date
from pydantic import BaseModel
from app.gamification_engine import (
    xp_for_correct_answer, level_for_xp, xp_to_next_level, xp_for_level, check_badges, BADGE_DEFINITIONS, BadgeType
)
from app.schemas import XPResponse, GamificationProfile

router = APIRouter()

# In-memory store (replace with PostgreSQL in production)
profiles: dict[str, GamificationProfile] = {}
badge_awards: dict[str, list[str]] = {}  # user_id -> [badge_type, ...]
daily_activity: dict[str, set[str]] = {}  # date.isoformat() -> {user_id, ...}

class AnswerInput(BaseModel):
    user_id: str
    correct: bool
    difficulty: float = 0.0
    response_time_ms: int = 5000
    current_streak: int = 0
    topic: str = "general"
    session_hour: int = 12

@router.post("/award-xp", response_model=XPResponse)
async def award_xp(input_data: AnswerInput):
    user_id = input_data.user_id
    
    # Initialize profile if needed
    if user_id not in profiles:
        profiles[user_id] = GamificationProfile(
            user_id=user_id,
            total_xp=0,
            current_level=1,
            streak_days=0,
            current_streak=0,
            badges=[],
            topics_studied=0,
            perfect_sessions=0,
            speed_answers=0,
            last_activity_date=None,
        )
    
    profile = profiles[user_id]
    
    if input_data.correct:
        xp = xp_for_correct_answer(input_data.difficulty, input_data.response_time_ms, input_data.current_streak)
        profile.total_xp += xp
        profile.current_level = level_for_xp(profile.total_xp)
        profile.speed_answers += 1 if input_data.response_time_ms < 3000 else 0
    else:
        xp = 0
        profile.speed_answers = 0
    
    # Track daily activity
    today = date.today().isoformat()
    if today not in daily_activity:
        daily_activity[today] = set()
    daily_activity[today].add(user_id)
    
    # Calculate streak
    current_streak = 0
    check_date = date.today()
    while check_date.isoformat() in daily_activity and user_id in daily_activity[check_date.isoformat()]:
        current_streak += 1
        check_date = date.today()
        # This is simplified — real implementation would iterate backwards
    
    profile.streak_days = current_streak
    profile.current_streak = min(input_data.current_streak + (1 if input_data.correct else 0), 100)
    profile.last_activity_date = today
    
    # Check new badges
    new_badges = check_badges(
        streak_days=profile.streak_days,
        topics_studied=profile.topics_studied,
        perfect_sessions=profile.perfect_sessions,
        speed_answers=profile.speed_answers,
        days_since_last_activity=None,
        session_hour=input_data.session_hour,
    )
    
    for badge in new_badges:
        if badge.type.value not in profile.badges:
            profile.badges.append(badge.type.value)
    
    return XPResponse(
        user_id=user_id,
        xp_earned=xp,
        total_xp=profile.total_xp,
        current_level=profile.current_level,
        xp_to_next_level=xp_to_next_level(profile.total_xp),
        streak_count=profile.current_streak,
        streak_days=profile.streak_days,
    )

@router.get("/profile/{user_id}", response_model=GamificationProfile)
async def get_profile(user_id: str):
    if user_id not in profiles:
        raise HTTPException(status_code=404, detail="Perfil no encontrado")
    return profiles[user_id]

@router.get("/badges")
async def list_badges():
    return {bt.value: b.model_dump() for bt, b in BADGE_DEFINITIONS.items()}

@router.get("/level-chart")
async def level_chart(max_level: int = Query(50, le=100)):
    return [
        {"level": lvl, "xp_required": xp_for_level(lvl), "xp_cumulative": sum(xp_for_level(i) for i in range(1, lvl + 1))}
        for lvl in range(1, max_level + 1)
    ]

@router.get("/health")
async def health():
    return {"status": "ok", "service": "gamification-svc"}
