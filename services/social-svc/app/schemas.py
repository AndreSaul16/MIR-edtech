from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


# --- Groups ---
class GroupCreate(BaseModel):
    name: str
    description: Optional[str] = None
    owner_id: str


class GroupOut(BaseModel):
    id: str
    name: str
    description: Optional[str]
    owner_id: str
    created_at: datetime
    member_count: int = 0
    model_config = {"from_attributes": True}


class MembershipAction(BaseModel):
    user_id: str


class MembershipOut(BaseModel):
    id: str
    group_id: str
    user_id: str
    role: str
    joined_at: datetime
    model_config = {"from_attributes": True}


# --- Goals ---
class GoalCreate(BaseModel):
    title: str
    target_value: int = 0
    # Aportes iniciales cooperativos {user_id: cantidad}.
    contributions: dict[str, int] = Field(default_factory=dict)


class GoalProgressOut(BaseModel):
    current_value: int
    target_value: int
    percent_complete: float
    completed: bool
    contributor_count: int


class GoalOut(BaseModel):
    id: str
    group_id: str
    title: str
    target_value: int
    contributions: dict[str, int]
    created_at: datetime
    progress: GoalProgressOut
    model_config = {"from_attributes": True}


# --- Messages / Feed ---
class MessageCreate(BaseModel):
    user_id: str
    body: str


class MessageOut(BaseModel):
    id: str
    group_id: str
    user_id: str
    body: str
    created_at: datetime
    model_config = {"from_attributes": True}


class FeedEntry(BaseModel):
    kind: str  # message | goal | join
    ref_id: str
    actor_id: str
    summary: str
    created_at: datetime


# --- Forum ---
class ThreadCreate(BaseModel):
    title: str
    body: str
    author_id: str
    specialty: Optional[str] = None


class ThreadOut(BaseModel):
    id: str
    title: str
    body: str
    author_id: str
    specialty: Optional[str]
    created_at: datetime
    model_config = {"from_attributes": True}


class ReplyCreate(BaseModel):
    author_id: str
    body: str


class ReplyOut(BaseModel):
    id: str
    thread_id: str
    author_id: str
    body: str
    votes: int
    created_at: datetime
    model_config = {"from_attributes": True}


class VoteRequest(BaseModel):
    # +1 upvote, -1 downvote (helpfulness, not competition).
    value: int = 1
