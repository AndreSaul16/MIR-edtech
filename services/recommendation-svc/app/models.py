from sqlalchemy import Column, String, Float, Integer, Boolean, DateTime, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class UserSignal(Base):
    """A single response/interaction event feeding the recommender."""
    __tablename__ = "user_signals"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    item_id = Column(String, nullable=False, index=True)
    specialty = Column(String, nullable=True, index=True)
    concept_tags = Column(JSON, default=list)     # list[str]
    correct = Column(Boolean, default=False)
    response_time_ms = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


class ItemFeature(Base):
    """Content-based feature vector for an item."""
    __tablename__ = "item_features"

    item_id = Column(String, primary_key=True)
    specialty = Column(String, nullable=True, index=True)
    concept_tags = Column(JSON, default=list)     # list[str]
    difficulty = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
