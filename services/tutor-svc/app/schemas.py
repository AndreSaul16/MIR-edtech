from pydantic import BaseModel, Field
from typing import Optional, List, Dict
from datetime import datetime


class ConversationCreate(BaseModel):
    user_id: str
    title: Optional[str] = None


class ConversationOut(BaseModel):
    id: str
    user_id: str
    title: Optional[str]
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class MessageOut(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    citations: List[dict] = []
    follow_ups: List[str] = []
    nli_verified: bool = False
    is_medical: bool = True
    provider: Optional[str] = None
    created_at: datetime
    model_config = {"from_attributes": True}


class MessageCreate(BaseModel):
    content: str = Field(min_length=1)
    p_mastery_context: Optional[Dict[str, float]] = None


class FeedbackCreate(BaseModel):
    rating: int
    comment: Optional[str] = None


class FeedbackOut(BaseModel):
    id: str
    message_id: str
    rating: int
    comment: Optional[str]
    created_at: datetime
    model_config = {"from_attributes": True}
