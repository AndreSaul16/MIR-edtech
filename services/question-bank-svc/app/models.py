from sqlalchemy import Column, String, Float, Integer, DateTime, Boolean, Text, JSON, ARRAY
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4

class Base(DeclarativeBase):
    pass

class Question(Base):
    __tablename__ = "questions"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    topic = Column(String, nullable=False, index=True)
    subtopic = Column(String, index=True)
    difficulty = Column(Float, default=0.0)  # IRT b parameter
    discrimination = Column(Float, default=1.0)  # IRT a parameter
    question_type = Column(String, nullable=False)  # mcq, open, fill_blanks, ordering
    stem = Column(Text, nullable=False)
    options = Column(JSON, nullable=True)  # [{"label": "A", "text": "..."}, ...]
    correct_answer = Column(String, nullable=False)
    explanation = Column(Text, nullable=True)
    hints = Column(JSON, nullable=True)  # ["Hint 1", "Hint 2"]
    tags = Column(ARRAY(String), default=[])
    estimated_time_seconds = Column(Integer, default=60)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
