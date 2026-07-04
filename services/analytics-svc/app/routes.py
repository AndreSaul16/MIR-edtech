from fastapi import APIRouter, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import datetime
from app.database import get_db
from app.models import ResponseEvent

router = APIRouter()


@router.post("/track-response")
async def track_response(event: dict, db: AsyncSession = Depends(get_db)):
    """Ingest a response event into the analytics pipeline (persisted in Postgres)."""
    row = ResponseEvent(
        user_id=event.get("user_id"),
        session_id=event.get("session_id"),
        question_id=event.get("question_id", "unknown"),
        topic=event.get("topic", "unknown"),
        correct=bool(event.get("correct", False)),
        response_time_ms=int(event.get("response_time_ms", 0) or 0),
        difficulty=float(event.get("difficulty", 0.0) or 0.0),
        quality=int(event.get("quality", 0) or 0),
        ability_before=float(event.get("ability_before", 0.0) or 0.0),
        ability_after=event.get("ability_after"),
        raw=event,
        ingested_at=datetime.utcnow().isoformat(),
    )
    db.add(row)
    await db.commit()

    total = await db.scalar(select(func.count()).select_from(ResponseEvent))
    return {"status": "ingested", "event_count": total}


@router.get("/dashboard/{user_id}")
async def user_dashboard(user_id: str, db: AsyncSession = Depends(get_db)):
    """Aggregate analytics for a student's dashboard."""
    result = await db.execute(
        select(ResponseEvent)
        .where(ResponseEvent.user_id == user_id)
        .order_by(ResponseEvent.ingested_at.asc())
    )
    user_events = list(result.scalars().all())

    if not user_events:
        return {"user_id": user_id, "message": "No data yet", "total_questions": 0}

    correct = sum(1 for e in user_events if e.correct)
    total = len(user_events)
    avg_time = sum((e.response_time_ms or 0) for e in user_events) / max(total, 1)

    ability_timeline = [
        {"timestamp": e.ingested_at or "", "ability": e.ability_after}
        for e in user_events if e.ability_after is not None
    ]

    topic_stats: dict[str, dict] = {}
    for e in user_events:
        topic = e.topic or "unknown"
        if topic not in topic_stats:
            topic_stats[topic] = {"total": 0, "correct": 0, "avg_time_ms": 0}
        topic_stats[topic]["total"] += 1
        if e.correct:
            topic_stats[topic]["correct"] += 1
        topic_stats[topic]["avg_time_ms"] += e.response_time_ms or 0

    for t in topic_stats:
        if topic_stats[t]["total"] > 0:
            topic_stats[t]["accuracy"] = round(topic_stats[t]["correct"] / topic_stats[t]["total"] * 100, 1)
            topic_stats[t]["avg_time_ms"] = round(topic_stats[t]["avg_time_ms"] / topic_stats[t]["total"])

    return {
        "user_id": user_id,
        "total_questions": total,
        "correct": correct,
        "accuracy": round(correct / max(total, 1) * 100, 1),
        "avg_response_time_ms": round(avg_time),
        "ability_timeline": ability_timeline[-50:],
        "topic_breakdown": topic_stats,
        "last_active": user_events[-1].ingested_at if user_events else None,
    }


@router.get("/cohort/{topic}")
async def cohort_analysis(topic: str, db: AsyncSession = Depends(get_db)):
    """Aggregate analytics across all students for a given topic."""
    result = await db.execute(select(ResponseEvent).where(ResponseEvent.topic == topic))
    topic_events = list(result.scalars().all())

    if not topic_events:
        return {"topic": topic, "total_students": 0, "total_responses": 0}

    students = {e.user_id for e in topic_events}
    correct = sum(1 for e in topic_events if e.correct)
    total = len(topic_events)

    question_stats: dict[str, dict] = {}
    for e in topic_events:
        qid = e.question_id or "unknown"
        if qid not in question_stats:
            question_stats[qid] = {"total": 0, "correct": 0, "difficulty": e.difficulty or 0}
        question_stats[qid]["total"] += 1
        if e.correct:
            question_stats[qid]["correct"] += 1

    for q in question_stats:
        qs = question_stats[q]
        qs["empirical_difficulty"] = round(1 - qs["correct"] / max(qs["total"], 1), 3)

    return {
        "topic": topic,
        "total_students": len(students),
        "total_responses": total,
        "overall_accuracy": round(correct / max(total, 1) * 100, 1),
        "question_calibration": [
            {"question_id": qid, **stats}
            for qid, stats in sorted(question_stats.items(), key=lambda x: x[1]["empirical_difficulty"], reverse=True)
        ],
    }


@router.get("/health")
async def health(db: AsyncSession = Depends(get_db)):
    total = await db.scalar(select(func.count()).select_from(ResponseEvent))
    return {"status": "ok", "service": "analytics-svc", "events_buffered": total or 0}
