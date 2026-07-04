from sqlalchemy import Column, String, Float, Integer, DateTime, JSON, ForeignKey
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4

class Base(DeclarativeBase):
    pass

class UserProgress(Base):
    __tablename__ = "user_progress"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    topic = Column(String, nullable=False, index=True)
    skill_id = Column(String, nullable=False)
    questions_attempted = Column(Integer, default=0)
    questions_correct = Column(Integer, default=0)
    total_time_spent_seconds = Column(Integer, default=0)
    current_ability = Column(Float, default=0.0)  # IRT theta
    mastery_probability = Column(Float, default=0.0)  # BKT p_learned
    streak_count = Column(Integer, default=0)
    last_activity_at = Column(DateTime, default=datetime.utcnow)
    # 'metadata' es un atributo reservado en la API Declarative de SQLAlchemy:
    # se expone como atributo Python 'extra' mapeado a la columna DB 'metadata'.
    extra = Column("metadata", JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class StudySession(Base):
    __tablename__ = "study_sessions"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    topic = Column(String, nullable=False)
    questions_seen = Column(Integer, default=0)
    questions_correct = Column(Integer, default=0)
    session_duration_seconds = Column(Integer, default=0)
    mode = Column(String, default="standard")  # standard, commute, exam, multiplayer
    started_at = Column(DateTime, default=datetime.utcnow)
    ended_at = Column(DateTime, nullable=True)
    fatigue_detected = Column(Integer, default=0)
