from pydantic import BaseModel
from typing import Optional

class XPResponse(BaseModel):
    user_id: str
    xp_earned: int
    total_xp: int
    current_level: int
    xp_to_next_level: int
    streak_count: int
    streak_days: int

class GamificationProfile(BaseModel):
    user_id: str
    total_xp: int
    current_level: int
    streak_days: int
    current_streak: int
    badges: list[str]
    topics_studied: int
    perfect_sessions: int
    speed_answers: int
    last_activity_date: Optional[str]
    model_config = {"from_attributes": True}
