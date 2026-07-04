from typing import Any, Optional

from pydantic import BaseModel, Field


class ClinicalCaseCreate(BaseModel):
    title: str
    specialty: str = "general"
    difficulty: str = "intermediate"
    demographics: str = ""
    chief_complaint: str = ""
    history: str = ""
    personality: str = ""
    anamnesis_qa: dict[str, str] = Field(default_factory=dict)
    key_questions: list[str] = Field(default_factory=list)
    exploration_findings: dict[str, str] = Field(default_factory=dict)
    key_explorations: list[str] = Field(default_factory=list)
    test_results: dict[str, str] = Field(default_factory=dict)
    key_tests: list[str] = Field(default_factory=list)
    correct_diagnosis: str = ""
    diagnosis_keywords: list[str] = Field(default_factory=list)
    differential: list[str] = Field(default_factory=list)


class ClinicalCaseOut(BaseModel):
    id: str
    title: str
    specialty: str
    difficulty: str
    demographics: str
    chief_complaint: str

    model_config = {"from_attributes": True}


class SessionCreate(BaseModel):
    case_id: str
    user_id: str = "anonymous"


class StudentMessage(BaseModel):
    type: str = "question"  # question | exploration | test | diagnosis | advance
    content: Optional[str] = None
    audio: Optional[str] = None  # base64 (modo voz -> STT fallback lo transcribe)


class TurnResponse(BaseModel):
    session_id: str
    state: str
    responder: str
    text: str
    completed: bool
    transcribed: Optional[str] = None
    audio: Optional[str] = None  # base64 (TTS fallback)
    report: Optional[dict[str, Any]] = None


class SessionOut(BaseModel):
    id: str
    case_id: str
    user_id: str
    current_state: str
    score: Optional[float]
    transcript: list[dict[str, Any]]

    model_config = {"from_attributes": True}
