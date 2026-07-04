from datetime import datetime
from uuid import uuid4

from sqlalchemy import Boolean, Column, DateTime, Integer, JSON, String, Text
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


def _uuid() -> str:
    return str(uuid4())


class AIGenerationJob(Base):
    """Job de generación IA de casos clínicos (diseño spec-v3 §3.4).

    El resultado (los casos generados, en estado 'draft') se persiste como JSON
    en `result_items` para no acoplar este servicio al banco de preguntas: la
    cola de revisión médica los promocionará al banco.
    """

    __tablename__ = "ai_generation_jobs"

    id = Column(String, primary_key=True, default=_uuid)
    type = Column(String, nullable=False, default="clinical_case")  # clinical_case|direct_question|image_interpretation
    user_id = Column(String, nullable=True)
    status = Column(String, nullable=False, default="pending")  # pending|generating|review|completed|failed
    params = Column(JSON, nullable=False, default=dict)
    result_items = Column(JSON, nullable=False, default=list)  # [caso, ...] status=draft
    error = Column(Text, nullable=True)
    cod_passes = Column(Integer, nullable=True)
    cove_verified = Column(Boolean, nullable=True)
    ai_model = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
