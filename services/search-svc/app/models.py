from sqlalchemy import Column, String, DateTime, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class SearchableItem(Base):
    """Denormalized, locally-owned search index row.

    Populated via POST /index (ingest). Keeps enough of the source question
    (stem + tags) to run full-text ranking without cross-service joins.
    """
    __tablename__ = "searchable_items"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    item_id = Column(String, nullable=False, unique=True, index=True)
    specialty = Column(String, nullable=False, index=True)
    difficulty = Column(String, nullable=False, index=True)  # easy | medium | hard
    source = Column(String, nullable=True)  # e.g. "MIR-2023", "forum"
    stem = Column(String, nullable=False)  # question text / forum title
    tags = Column(JSON, default=list)  # list[str]
    indexed_at = Column(DateTime, default=datetime.utcnow)


class UserActivity(Base):
    """Lightweight trail of items a user recently interacted with.

    Backs GET /me/continue. Populated opportunistically when an item is
    searched/opened; placeholder until session-svc emits real events.
    """
    __tablename__ = "user_activity"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    item_id = Column(String, nullable=False)
    specialty = Column(String, nullable=True)
    last_seen_at = Column(DateTime, default=datetime.utcnow, index=True)
