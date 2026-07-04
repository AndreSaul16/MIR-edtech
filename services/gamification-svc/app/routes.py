from fastapi import APIRouter, HTTPException, Query, Depends
from datetime import date, timedelta
from pydantic import BaseModel
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.models import GamificationProfileDB, DailyActivityDB
from app.gamification_engine import (
    xp_for_correct_answer, level_for_xp, xp_to_next_level, xp_for_level, check_badges, BADGE_DEFINITIONS, BadgeType
)
from app.schemas import XPResponse, GamificationProfile

router = APIRouter()


class AnswerInput(BaseModel):
    user_id: str
    correct: bool
    difficulty: float = 0.0
    response_time_ms: int = 5000
    current_streak: int = 0
    topic: str = "general"
    session_hour: int = 12


async def _compute_streak(db: AsyncSession, user_id: str) -> int:
    """Consecutive-day streak counting backwards from today."""
    result = await db.execute(
        select(DailyActivityDB.activity_date).where(DailyActivityDB.user_id == user_id)
    )
    active_dates = {row[0] for row in result.all()}
    streak = 0
    check_date = date.today()
    while check_date.isoformat() in active_dates:
        streak += 1
        check_date = check_date - timedelta(days=1)
    return streak


@router.post("/award-xp", response_model=XPResponse)
async def award_xp(input_data: AnswerInput, db: AsyncSession = Depends(get_db)):
    user_id = input_data.user_id

    result = await db.execute(
        select(GamificationProfileDB).where(GamificationProfileDB.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        profile = GamificationProfileDB(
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
        db.add(profile)

    if input_data.correct:
        xp = xp_for_correct_answer(
            input_data.difficulty, input_data.response_time_ms, input_data.current_streak
        )
        profile.total_xp += xp
        profile.current_level = level_for_xp(profile.total_xp)
        profile.speed_answers += 1 if input_data.response_time_ms < 3000 else 0
    else:
        xp = 0
        profile.speed_answers = 0

    # Track daily activity (idempotent per day)
    today = date.today().isoformat()
    existing = await db.execute(
        select(DailyActivityDB).where(
            and_(DailyActivityDB.user_id == user_id, DailyActivityDB.activity_date == today)
        )
    )
    if existing.scalar_one_or_none() is None:
        db.add(DailyActivityDB(user_id=user_id, activity_date=today))
        await db.flush()

    profile.streak_days = await _compute_streak(db, user_id)
    profile.current_streak = min(input_data.current_streak + (1 if input_data.correct else 0), 100)
    profile.last_activity_date = today

    new_badges = check_badges(
        streak_days=profile.streak_days,
        topics_studied=profile.topics_studied,
        perfect_sessions=profile.perfect_sessions,
        speed_answers=profile.speed_answers,
        days_since_last_activity=None,
        session_hour=input_data.session_hour,
    )
    badges = list(profile.badges or [])
    for badge in new_badges:
        if badge.type.value not in badges:
            badges.append(badge.type.value)
    profile.badges = badges  # reassign so JSON column change is tracked

    await db.commit()
    await db.refresh(profile)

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
async def get_profile(user_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(GamificationProfileDB).where(GamificationProfileDB.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Perfil no encontrado")
    return profile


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
