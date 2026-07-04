from sqlalchemy import Column, String, Float, Integer, DateTime, Boolean, Text, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class Exam(Base):
    """Examen parametrizado orquestado por study-svc."""

    __tablename__ = "exams"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    mode = Column(String, nullable=False, default="tutor")  # tutor | simulacro | review
    status = Column(String, nullable=False, default="in_progress")  # in_progress | paused | completed
    topics = Column(JSON, default=list)  # list[str]
    num_questions = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class ExamItem(Base):
    """Pregunta seleccionada para un examen (snapshot de la pregunta)."""

    __tablename__ = "exam_items"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    exam_id = Column(String, nullable=False, index=True)
    question_id = Column(String, nullable=False)
    position = Column(Integer, default=0)
    topic = Column(String, nullable=False)
    difficulty = Column(Float, default=0.0)          # IRT b
    discrimination = Column(Float, default=1.0)       # IRT a
    guessing = Column(Float, default=0.25)            # IRT c
    inattention = Column(Float, default=0.0)          # IRT d
    question_type = Column(String, default="mcq")
    stem = Column(Text, nullable=False)
    options = Column(JSON, nullable=True)             # [{"label": "A", "text": "..."}]
    correct_answer = Column(String, nullable=False)
    explanation = Column(Text, nullable=True)
    answered = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Answer(Base):
    """Respuesta registrada + resultado FSRS/IRT devuelto por algorithm-svc."""

    __tablename__ = "answers"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    exam_id = Column(String, nullable=False, index=True)
    item_id = Column(String, nullable=False, index=True)
    skill_id = Column(String, nullable=True)
    selected_answer = Column(String, nullable=True)
    is_correct = Column(Boolean, default=False)
    response_time_ms = Column(Integer, default=0)
    fsrs_rating = Column(Integer, nullable=True)          # 1-4
    stability = Column(Float, nullable=True)
    difficulty = Column(Float, nullable=True)
    retrievability = Column(Float, nullable=True)
    mastery_probability = Column(Float, nullable=True)
    updated_ability = Column(Float, nullable=True)
    next_review = Column(DateTime, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
