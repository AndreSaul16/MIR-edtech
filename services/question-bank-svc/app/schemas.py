from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

class QuestionCreate(BaseModel):
    topic: str
    subtopic: Optional[str] = None
    difficulty: float = 0.0
    discrimination: float = 1.0
    question_type: str = "mcq"
    stem: str
    options: Optional[list[dict]] = None
    correct_answer: str
    explanation: Optional[str] = None
    hints: Optional[list[str]] = None
    tags: list[str] = Field(default_factory=list)
    estimated_time_seconds: int = 60

class QuestionOut(BaseModel):
    id: str
    topic: str
    subtopic: Optional[str]
    difficulty: float
    discrimination: float
    question_type: str
    stem: str
    options: Optional[list[dict]]
    correct_answer: str
    explanation: Optional[str]
    hints: Optional[list[str]]
    tags: list[str]
    estimated_time_seconds: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
