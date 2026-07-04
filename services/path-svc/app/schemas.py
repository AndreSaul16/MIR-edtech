from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class ModuleIn(BaseModel):
    title: str
    concept_tags: list[str] = Field(default_factory=list)
    prerequisites: list[str] = Field(default_factory=list)
    estimated_minutes: int = 60
    order_index: int = 0


class ModuleOut(BaseModel):
    id: str
    path_id: str
    title: str
    concept_tags: list[str]
    prerequisites: list[str]
    estimated_minutes: int
    order_index: int
    model_config = {"from_attributes": True}


class PathIn(BaseModel):
    title: str
    specialty: str
    description: str = ""
    modules: list[ModuleIn] = Field(default_factory=list)


class PathOut(BaseModel):
    id: str
    title: str
    specialty: str
    description: str
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class PathDetail(PathOut):
    modules: list[ModuleOut] = Field(default_factory=list)


class EnrollOut(BaseModel):
    id: str
    user_id: str
    path_id: str
    completed_modules: list[str]
    enrolled_at: datetime
    model_config = {"from_attributes": True}


class StudyPlanWeek(BaseModel):
    week: int
    modules: list[str]
    total_minutes: int


class StudyPlanResponse(BaseModel):
    user_id: str
    weeks: list[StudyPlanWeek]
