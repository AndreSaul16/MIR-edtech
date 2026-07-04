from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, String, Float, Integer, DateTime, JSON, ForeignKey
from sqlalchemy.orm import DeclarativeBase, relationship


class Base(DeclarativeBase):
    pass


class ClinicalCase(Base):
    """Caso clínico estandarizado que instancia un paciente virtual."""

    __tablename__ = "clinical_cases"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    title = Column(String, nullable=False)
    specialty = Column(String, nullable=False, default="general")
    difficulty = Column(String, nullable=False, default="intermediate")

    # Ficha del caso — dirige a los agentes paciente/laboratorio/evaluador.
    demographics = Column(String, nullable=False, default="")
    chief_complaint = Column(String, nullable=False, default="")
    history = Column(String, nullable=False, default="")
    personality = Column(String, nullable=False, default="")

    # Estructuras por estado de la consulta (JSON).
    anamnesis_qa = Column(JSON, default=dict)          # keyword -> respuesta del paciente
    key_questions = Column(JSON, default=list)         # keywords de anamnesis esperados
    exploration_findings = Column(JSON, default=dict)  # maniobra keyword -> hallazgo
    key_explorations = Column(JSON, default=list)
    test_results = Column(JSON, default=dict)          # prueba keyword -> resultado
    key_tests = Column(JSON, default=list)

    correct_diagnosis = Column(String, nullable=False, default="")
    diagnosis_keywords = Column(JSON, default=list)    # keywords que validan el diagnóstico
    differential = Column(JSON, default=list)

    created_at = Column(DateTime, default=datetime.utcnow)


class VSPSession(Base):
    """Sesión de consulta de un estudiante con un paciente virtual."""

    __tablename__ = "vsp_sessions"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    case_id = Column(String, ForeignKey("clinical_cases.id"), nullable=False, index=True)
    user_id = Column(String, nullable=False, index=True, default="anonymous")

    current_state = Column(String, nullable=False, default="ANAMNESIS")
    transcript = Column(JSON, default=list)   # lista de turnos {role, type, text, state}
    # progreso de cobertura para el evaluador (listas, no sets, por serialización JSON)
    progress = Column(JSON, default=dict)     # {asked, explorations, tests, diagnosis}
    score = Column(Float, nullable=True)
    report = Column(JSON, nullable=True)

    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    turns = relationship("VSPTurn", back_populates="session", cascade="all, delete-orphan")


class VSPTurn(Base):
    """Un turno individual (estudiante -> paciente/lab/evaluador)."""

    __tablename__ = "vsp_turns"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    session_id = Column(String, ForeignKey("vsp_sessions.id"), nullable=False, index=True)
    turn_index = Column(Integer, nullable=False, default=0)

    state = Column(String, nullable=False)
    student_type = Column(String, nullable=False, default="question")
    student_text = Column(String, nullable=False, default="")
    responder = Column(String, nullable=False, default="patient")  # patient|lab|evaluator|system
    response_text = Column(String, nullable=False, default="")

    created_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("VSPSession", back_populates="turns")
