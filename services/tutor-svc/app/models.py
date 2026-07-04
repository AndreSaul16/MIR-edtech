from sqlalchemy import Column, String, Integer, Boolean, DateTime, JSON, Text, ForeignKey
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


def _uuid() -> str:
    return str(uuid4())


class RagSource(Base):
    """A citable knowledge source (clinical guideline, textbook, society consensus)."""

    __tablename__ = "rag_sources"

    id = Column(String, primary_key=True, default=_uuid)
    title = Column(String, nullable=False)
    source_type = Column(String, nullable=False, default="guideline")  # guideline|textbook|society_consensus
    url = Column(String, nullable=True)
    publisher = Column(String, nullable=True)
    year = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class RagChunk(Base):
    """A retrievable passage. In prod `embedding` is a pgvector column;
    here it is a JSON list of floats so dev/test run on plain SQLite/Postgres."""

    __tablename__ = "rag_chunks"

    id = Column(String, primary_key=True, default=_uuid)
    source_id = Column(String, ForeignKey("rag_sources.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    chunk_index = Column(Integer, default=0)
    embedding = Column(JSON, nullable=True)  # list[float], dim=EMBEDDING_DIM
    created_at = Column(DateTime, default=datetime.utcnow)


class TutorConversation(Base):
    __tablename__ = "tutor_conversations"

    id = Column(String, primary_key=True, default=_uuid)
    user_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TutorMessage(Base):
    __tablename__ = "tutor_messages"

    id = Column(String, primary_key=True, default=_uuid)
    conversation_id = Column(String, ForeignKey("tutor_conversations.id"), nullable=False, index=True)
    role = Column(String, nullable=False)  # user | assistant
    content = Column(Text, nullable=False, default="")
    citations = Column(JSON, default=list)      # [{source_id, title, snippet}]
    follow_ups = Column(JSON, default=list)     # [str]
    nli_verified = Column(Boolean, default=False)
    nli_score = Column(String, nullable=True)   # stored as string to keep JSON-agnostic
    is_medical = Column(Boolean, default=True)
    provider = Column(String, nullable=True)    # which LLM provider produced the answer
    created_at = Column(DateTime, default=datetime.utcnow)


class TutorFeedback(Base):
    __tablename__ = "tutor_feedback"

    id = Column(String, primary_key=True, default=_uuid)
    message_id = Column(String, ForeignKey("tutor_messages.id"), nullable=False, index=True)
    rating = Column(Integer, nullable=False)  # -1 | 0 | 1 (thumbs) or 1..5
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
