from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime


ExamMode = Literal["tutor", "simulacro", "review"]


class QuestionIn(BaseModel):
    """Pregunta opcional aportada en el body de /exam/create.

    Si el cliente envía preguntas, se usan tal cual; en caso contrario
    study-svc selecciona del pool en memoria (ver routes.select_questions).
    """

    question_id: str
    topic: str
    stem: str
    correct_answer: str
    options: Optional[list[dict]] = None
    question_type: str = "mcq"
    difficulty: float = 0.0
    discrimination: float = 1.0
    guessing: float = 0.25
    inattention: float = 0.0
    explanation: Optional[str] = None


class ExamCreate(BaseModel):
    user_id: str
    topics: list[str] = Field(default_factory=list)
    num_questions: int = Field(default=10, ge=1, le=200)
    mode: ExamMode = "tutor"
    questions: Optional[list[QuestionIn]] = None


class ExamItemOut(BaseModel):
    id: str
    question_id: str
    position: int
    topic: str
    question_type: str
    stem: str
    options: Optional[list[dict]] = None
    difficulty: float
    discrimination: float
    answered: bool
    model_config = {"from_attributes": True}


class ExamOut(BaseModel):
    exam_id: str
    user_id: str
    mode: str
    status: str
    topics: list[str]
    num_questions: int
    created_at: datetime
    questions: list[ExamItemOut]


class ExamStatusOut(BaseModel):
    exam_id: str
    user_id: str
    mode: str
    status: str
    topics: list[str]
    num_questions: int
    answered_count: int
    correct_count: int
    progress_pct: float
    created_at: datetime
    updated_at: datetime


class SubmitAnswer(BaseModel):
    item_id: str
    selected_answer: str
    response_time_ms: int = Field(default=0, ge=0)


class AnswerFeedback(BaseModel):
    answer_id: str
    item_id: str
    is_correct: bool
    correct_answer: str
    explanation: Optional[str] = None
    fsrs_rating: Optional[int] = None
    stability: Optional[float] = None
    difficulty: Optional[float] = None
    retrievability: Optional[float] = None
    mastery_probability: Optional[float] = None
    updated_ability: Optional[float] = None
    recommended_ease: Optional[str] = None
    next_review: Optional[str] = None
    algorithm_available: bool


class ExamStateOut(BaseModel):
    exam_id: str
    status: str


class DailyCard(BaseModel):
    item_id: str
    exam_id: str
    topic: str
    kind: Literal["review", "new"]
    next_review: Optional[datetime] = None
    fsrs_rating: Optional[int] = None


class DailyPlan(BaseModel):
    user_id: str
    generated_at: datetime
    due_reviews: list[DailyCard]
    new_cards: list[DailyCard]
    total: int
