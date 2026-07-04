from sqlalchemy import Column, String, Float, Integer, DateTime, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class ItemCalibration(Base):
    """Current calibrated IRT 4PL parameters and lifecycle state for an item."""
    __tablename__ = "item_calibration"

    item_id = Column(String, primary_key=True)
    a = Column(Float, default=1.0)      # discrimination
    b = Column(Float, default=0.0)      # difficulty
    c = Column(Float, default=0.2)      # pseudo-guessing (lower asymptote)
    d = Column(Float, default=0.0)      # inattention
    n_responses = Column(Integer, default=0)
    state = Column(String, default="uncalibrated")  # uncalibrated|provisional|calibrated|needs_review
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)


class CalibrationHistory(Base):
    """Append-only log of every calibration run per item, for audit & drift."""
    __tablename__ = "calibration_history"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    item_id = Column(String, nullable=False, index=True)
    a = Column(Float)
    b = Column(Float)
    c = Column(Float)
    d = Column(Float)
    n_responses = Column(Integer, default=0)
    state = Column(String)
    delta_b = Column(Float, default=0.0)   # |b_new - b_old|
    drift = Column(Integer, default=0)     # 1 if drift flagged this run
    run_id = Column(String, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
