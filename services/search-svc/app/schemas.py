from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class IndexRequest(BaseModel):
    item_id: str
    specialty: str
    difficulty: str = "medium"  # easy | medium | hard
    source: Optional[str] = None
    stem: str
    tags: list[str] = Field(default_factory=list)


class SearchableItemOut(BaseModel):
    item_id: str
    specialty: str
    difficulty: str
    source: Optional[str]
    stem: str
    tags: list[str]
    model_config = {"from_attributes": True}


class SearchHit(BaseModel):
    item_id: str
    specialty: str
    difficulty: str
    source: Optional[str] = None
    stem: str
    tags: list[str] = Field(default_factory=list)
    score: float


class SearchResponse(BaseModel):
    query: str
    total: int
    results: list[SearchHit]


class Suggestion(BaseModel):
    text: str
    item_id: str


class SuggestResponse(BaseModel):
    query: str
    suggestions: list[Suggestion]


class SpecialtyCount(BaseModel):
    specialty: str
    count: int


class ContinueItem(BaseModel):
    item_id: str
    specialty: Optional[str] = None
    last_seen_at: datetime
