from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class ProgressUpdate(BaseModel):
    user_id: str
    topic: str
    skill_id: str
    questions_attempted: int = 0
    questions_correct: int = 0
    total_time_spent_seconds: int = 0
    current_ability: float = 0.0
    mastery_probability: float = 0.0
    streak_count: int = 0


class ProgressOut(BaseModel):
    id: str
    user_id: str
    topic: str
    skill_id: str
    questions_attempted: int
    questions_correct: int
    total_time_spent_seconds: int
    current_ability: float
    mastery_probability: float
    streak_count: int
    last_activity_at: datetime
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class SessionCreate(BaseModel):
    user_id: str
    topic: str
    mode: str = "standard"


class SessionOut(BaseModel):
    id: str
    user_id: str
    topic: str
    questions_seen: int
    questions_correct: int
    session_duration_seconds: int
    mode: str
    started_at: datetime
    ended_at: Optional[datetime]
    fatigue_detected: int
    model_config = {"from_attributes": True}


class PersonalBestResponse(BaseModel):
    """ADR-010 compliant: personal best without peer comparison."""
    user_id: str
    topic: str
    best_accuracy: float              # highest accuracy across sessions
    best_streak: int                  # longest correct-answer streak
    fastest_response_ms: int          # fastest correct response
    total_questions: int              # total questions for this topic
    improvement_vs_last_week_pct: float  # accuracy change vs last week
    trend: str = "stable"             # improving | stable | declining
    last_7_days_accuracy: float = 0.0
    last_30_days_accuracy: float = 0.0
    all_time_accuracy: float = 0.0
