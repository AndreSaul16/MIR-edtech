from enum import Enum
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from uuid import uuid4
from sqlalchemy import Column, String, Integer, DateTime
from sqlalchemy.orm import DeclarativeBase


class SubscriptionStatus(str, Enum):
    FREE = "free"
    PREMIUM = "premium"
    CANCELLED = "cancelled"
    PAST_DUE = "past_due"


# --- Pydantic contracts (kept for API documentation / typing) ---

class Subscription(BaseModel):
    id: str
    user_id: str
    status: SubscriptionStatus = SubscriptionStatus.FREE
    stripe_customer_id: Optional[str] = None
    stripe_subscription_id: Optional[str] = None
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    questions_used: int = 0
    questions_limit: int = 50  # Default free tier limit
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    model_config = {"from_attributes": True}


class UsageResponse(BaseModel):
    user_id: str
    questions_used: int
    questions_limit: int
    remaining: int
    is_exceeded: bool
    subscription_status: SubscriptionStatus


class CheckoutRequest(BaseModel):
    user_id: str
    success_url: str = "http://localhost:3000/billing/success"
    cancel_url: str = "http://localhost:3000/billing"


class CheckoutResponse(BaseModel):
    checkout_url: str
    session_id: str


class SubscriptionResponse(BaseModel):
    user_id: str
    status: SubscriptionStatus
    stripe_customer_id: Optional[str] = None
    current_period_end: Optional[datetime] = None
    questions_limit: int = 50


# --- SQLAlchemy persistence ---

class Base(DeclarativeBase):
    pass


class SubscriptionDB(Base):
    __tablename__ = "subscriptions"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, unique=True, index=True)
    status = Column(String, nullable=False, default=SubscriptionStatus.FREE.value)
    stripe_customer_id = Column(String, nullable=True)
    stripe_subscription_id = Column(String, nullable=True)
    current_period_start = Column(DateTime, nullable=True)
    current_period_end = Column(DateTime, nullable=True)
    questions_used = Column(Integer, default=0)
    questions_limit = Column(Integer, default=50)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UsageRecord(Base):
    """Append-only log of usage events for auditing / metering."""
    __tablename__ = "usage_records"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    questions_delta = Column(Integer, default=0)
    recorded_at = Column(DateTime, default=datetime.utcnow)
