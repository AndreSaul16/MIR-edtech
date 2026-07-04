from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text, and_
from typing import List, Optional
from datetime import datetime, timedelta
from app.models import ResponseEvent, FatigueSignal

router = APIRouter()

# In-memory fallback (simplified analytics without full DB dependency for now)
_events: list[dict] = []

@router.post("/track-response")
async def track_response(event: dict):
    """Ingest a response event into the analytics pipeline."""
    _events.append({
        **event,
        "ingested_at": datetime.utcnow().isoformat(),
    })
    return {"status": "ingested", "event_count": len(_events)}

@router.get("/dashboard/{user_id}")
async def user_dashboard(user_id: str):
    """Aggregate analytics for a student's dashboard."""
    user_events = [e for e in _events if e.get("user_id") == user_id]
    
    if not user_events:
        return {"user_id": user_id, "message": "No data yet", "total_questions": 0}
    
    correct = sum(1 for e in user_events if e.get("correct"))
    total = len(user_events)
    avg_time = sum(e.get("response_time_ms", 0) for e in user_events) / max(total, 1)
    
    # Ability progression over time
    ability_timeline = [
        {"timestamp": e.get("ingested_at", ""), "ability": e.get("ability_after", 0.0)}
        for e in user_events if "ability_after" in e
    ]
    
    # Topic breakdown
    topic_stats = {}
    for e in user_events:
        topic = e.get("topic", "unknown")
        if topic not in topic_stats:
            topic_stats[topic] = {"total": 0, "correct": 0, "avg_time_ms": 0}
        topic_stats[topic]["total"] += 1
        if e.get("correct"):
            topic_stats[topic]["correct"] += 1
        topic_stats[topic]["avg_time_ms"] += e.get("response_time_ms", 0)
    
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
        "last_active": user_events[-1].get("ingested_at") if user_events else None,
    }

@router.get("/cohort/{topic}")
async def cohort_analysis(topic: str):
    """Aggregate analytics across all students for a given topic."""
    topic_events = [e for e in _events if e.get("topic") == topic]
    
    if not topic_events:
        return {"topic": topic, "total_students": 0, "total_responses": 0}
    
    students = set(e.get("user_id") for e in topic_events)
    correct = sum(1 for e in topic_events if e.get("correct"))
    total = len(topic_events)
    
    # Difficulty calibration: which questions are too hard/easy?
    question_stats = {}
    for e in topic_events:
        qid = e.get("question_id", "unknown")
        if qid not in question_stats:
            question_stats[qid] = {"total": 0, "correct": 0, "difficulty": e.get("difficulty", 0)}
        question_stats[qid]["total"] += 1
        if e.get("correct"):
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
async def health():
    return {"status": "ok", "service": "analytics-svc", "events_buffered": len(_events)}
