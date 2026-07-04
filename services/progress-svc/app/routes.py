from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from typing import List
from datetime import datetime, timedelta
from app.database import get_db
from app.models import UserProgress, StudySession
from app.schemas import ProgressUpdate, ProgressOut, SessionCreate, SessionOut, PersonalBestResponse

router = APIRouter()

@router.post("/progress", response_model=ProgressOut, status_code=201)
async def upsert_progress(update: ProgressUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(UserProgress).where(
            and_(UserProgress.user_id == update.user_id, UserProgress.skill_id == update.skill_id)
        )
    )
    progress = result.scalar_one_or_none()

    if progress:
        progress.questions_attempted += update.questions_attempted
        progress.questions_correct += update.questions_correct
        progress.total_time_spent_seconds += update.total_time_spent_seconds
        progress.current_ability = update.current_ability
        progress.mastery_probability = update.mastery_probability
        progress.streak_count = update.streak_count
        progress.last_activity_at = datetime.utcnow()
    else:
        progress = UserProgress(**update.model_dump(), last_activity_at=datetime.utcnow())
        db.add(progress)

    await db.commit()
    await db.refresh(progress)
    return progress

@router.get("/progress/{user_id}", response_model=List[ProgressOut])
async def get_user_progress(
    user_id: str,
    topic: str = Query(None),
    db: AsyncSession = Depends(get_db),
):
    query = select(UserProgress).where(UserProgress.user_id == user_id)
    if topic:
        query = query.where(UserProgress.topic == topic)
    result = await db.execute(query)
    return list(result.scalars().all())

@router.post("/sessions", response_model=SessionOut, status_code=201)
async def start_session(session: SessionCreate, db: AsyncSession = Depends(get_db)):
    db_session = StudySession(**session.model_dump(), started_at=datetime.utcnow())
    db.add(db_session)
    await db.commit()
    await db.refresh(db_session)
    return db_session

@router.put("/sessions/{session_id}/end", response_model=SessionOut)
async def end_session(
    session_id: str,
    questions_seen: int = 0,
    questions_correct: int = 0,
    fatigue_detected: int = 0,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(StudySession).where(StudySession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Sesion no encontrada")

    session.ended_at = datetime.utcnow()
    session.questions_seen = questions_seen
    session.questions_correct = questions_correct
    session.fatigue_detected = fatigue_detected
    session.session_duration_seconds = int((session.ended_at - session.started_at).total_seconds())

    await db.commit()
    await db.refresh(session)
    return session

@router.get("/personal-best/{user_id}", response_model=List[PersonalBestResponse])
async def get_personal_best(user_id: str, db: AsyncSession = Depends(get_db)):
    """
    ADR-010 compliant: personal best without peer comparison.
    Returns user's personal progress over time with growth indicators,
    comparing the user only to their own past performance.
    """
    now = datetime.utcnow()
    seven_days_ago = now - timedelta(days=7)
    thirty_days_ago = now - timedelta(days=30)

    # Get all progress records for this user
    result = await db.execute(
        select(UserProgress).where(UserProgress.user_id == user_id)
    )
    progress_rows = list(result.scalars().all())

    # Get sessions for time-windowed accuracy
    sessions_recent = await db.execute(
        select(
            StudySession.topic,
            func.sum(StudySession.questions_correct).label("correct"),
            func.sum(StudySession.questions_seen).label("seen"),
        )
        .where(
            and_(
                StudySession.user_id == user_id,
                StudySession.ended_at >= seven_days_ago,
            )
        )
        .group_by(StudySession.topic)
    )
    recent_stats = {(r.topic, r.correct, r.seen) for r in sessions_recent}

    # Aggregate by topic
    topic_data: dict[str, dict] = {}
    for row in progress_rows:
        t = row.topic
        if t not in topic_data:
            topic_data[t] = {
                "user_id": user_id,
                "topic": t,
                "total_questions": 0,
                "total_correct": 0,
                "max_streak": 0,
                "fastest_ms": float("inf"),
            }
        td = topic_data[t]
        td["total_questions"] += row.questions_attempted
        td["total_correct"] += row.questions_correct
        if row.streak_count > td["max_streak"]:
            td["max_streak"] = row.streak_count

    # Compute per-topic personal bests
    results: list[PersonalBestResponse] = []
    for t, td in topic_data.items():
        total_q = td["total_questions"]
        total_c = td["total_correct"]

        # All-time accuracy
        all_time_acc = round(total_c / max(total_q, 1), 3)

        # Recent accuracy (last 7 days from sessions)
        last_7_acc = 0.0
        last_30_acc = 0.0
        recent_by_topic = await db.execute(
            select(
                func.sum(StudySession.questions_correct),
                func.sum(StudySession.questions_seen),
            ).where(
                and_(
                    StudySession.user_id == user_id,
                    StudySession.topic == t,
                    StudySession.ended_at >= seven_days_ago,
                )
            )
        )
        r7 = recent_by_topic.one_or_none()
        if r7 and r7[1] and r7[1] > 0:
            last_7_acc = round(r7[0] / r7[1], 3)

        recent_30 = await db.execute(
            select(
                func.sum(StudySession.questions_correct),
                func.sum(StudySession.questions_seen),
            ).where(
                and_(
                    StudySession.user_id == user_id,
                    StudySession.topic == t,
                    StudySession.ended_at >= thirty_days_ago,
                )
            )
        )
        r30 = recent_30.one_or_none()
        if r30 and r30[1] and r30[1] > 0:
            last_30_acc = round(r30[0] / r30[1], 3)

        # Improvement vs last week
        improv = round((last_7_acc - all_time_acc) * 100, 1) if last_7_acc > 0 else 0.0

        # Determine trend
        if improv > 5:
            trend = "improving"
        elif improv < -5:
            trend = "declining"
        else:
            trend = "stable"

        results.append(PersonalBestResponse(
            user_id=user_id,
            topic=t,
            best_accuracy=all_time_acc,
            best_streak=td["max_streak"],
            fastest_response_ms=0,  # Not tracked in current schema
            total_questions=total_q,
            improvement_vs_last_week_pct=improv,
            trend=trend,
            last_7_days_accuracy=last_7_acc,
            last_30_days_accuracy=last_30_acc,
            all_time_accuracy=all_time_acc,
        ))

    return results

@router.get("/health")
async def health():
    return {"status": "ok", "service": "progress-svc"}
