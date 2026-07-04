from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class SignalIn(BaseModel):
    user_id: str
    item_id: str
    specialty: Optional[str] = None
    concept_tags: list[str] = Field(default_factory=list)
    correct: bool = False
    response_time_ms: int = 0


class SignalOut(BaseModel):
    id: str
    user_id: str
    item_id: str
    specialty: Optional[str]
    concept_tags: list[str]
    correct: bool
    response_time_ms: int
    created_at: datetime
    model_config = {"from_attributes": True}


class Recommendation(BaseModel):
    item_id: str
    score: float


class NextResponse(BaseModel):
    user_id: str
    recommendations: list[Recommendation]
    gaps_source: str = "local"  # "algorithm-svc" | "local"


class RelatedResponse(BaseModel):
    item_id: str
    related: list[Recommendation]
