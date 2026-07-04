from sqlalchemy import Column, String, Float, Integer, DateTime, Boolean, Text, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4

class Base(DeclarativeBase):
    pass

class ResponseEvent(Base):
    __tablename__ = "responses"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    session_id = Column(String, index=True)
    question_id = Column(String, nullable=False)
    topic = Column(String, nullable=False)
    correct = Column(Boolean, nullable=False)
    response_time_ms = Column(Integer, nullable=False)
    difficulty = Column(Float, default=0.0)
    quality = Column(Integer, default=0)
    ability_before = Column(Float, default=0.0)
    ability_after = Column(Float, default=0.0)
    server_ts = Column(DateTime, default=datetime.utcnow, nullable=False)

class FatigueSignal(Base):
    __tablename__ = "fatigue_signals"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    session_id = Column(String, index=True)
    hrv_ms = Column(Float)
    current_hr_bpm = Column(Float)
    resting_hr_bpm = Column(Float)
    stress_index = Column(Float)
    fatigue_score = Column(Float)
    attention_score = Column(Float)
    recommendation = Column(String)
    device_type = Column(String, default="generic")
    computed_at = Column(DateTime, default=datetime.utcnow, nullable=False)
