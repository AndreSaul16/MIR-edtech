from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class GenerateCaseRequest(BaseModel):
    specialty: Optional[str] = None
    concept_tags: Optional[List[str]] = None
    difficulty: float = 0.0            # irt_b objetivo
    type: str = "clinical_case"        # clinical_case | direct_question | image_interpretation
    count: int = Field(default=1, ge=1, le=5)
    num_options: int = Field(default=4, ge=2, le=5)
    user_id: Optional[str] = None


class CaseOption(BaseModel):
    label: str
    text: str


class GeneratedCase(BaseModel):
    stem: str
    type: str
    specialty: str
    concept_tags: List[str]
    difficulty: float
    diagnosis: str
    options: List[CaseOption]
    correct_answer: str
    explanation: str
    density_level: int
    cod_passes: int
    cove_verified: bool
    cove_notes: List[str] = []
    ai_model: str
    ai_generated: bool = True
    status: str = "draft"


class JobOut(BaseModel):
    job_id: str
    status: str
    type: str
    cod_passes: Optional[int] = None
    cove_verified: Optional[bool] = None
    ai_model: Optional[str] = None
    items: List[GeneratedCase] = []
    created_at: datetime
    completed_at: Optional[datetime] = None
