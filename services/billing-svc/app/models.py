from enum import Enum
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class SubscriptionStatus(str, Enum):
    FREE = "free"
    PREMIUM = "premium"
    CANCELLED = "cancelled"
    PAST_DUE = "past_due"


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
