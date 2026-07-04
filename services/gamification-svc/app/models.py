from sqlalchemy import Column, String, Integer, DateTime, JSON, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class GamificationProfileDB(Base):
    __tablename__ = "gamification_profiles"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, unique=True, index=True)
    total_xp = Column(Integer, default=0)
    current_level = Column(Integer, default=1)
    streak_days = Column(Integer, default=0)
    current_streak = Column(Integer, default=0)
    badges = Column(JSON, default=list)
    topics_studied = Column(Integer, default=0)
    perfect_sessions = Column(Integer, default=0)
    speed_answers = Column(Integer, default=0)
    last_activity_date = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DailyActivityDB(Base):
    __tablename__ = "gamification_daily_activity"
    __table_args__ = (UniqueConstraint("user_id", "activity_date", name="uq_user_activity_date"),)

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    activity_date = Column(String, nullable=False, index=True)  # date.isoformat()
