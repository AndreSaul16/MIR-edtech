from sqlalchemy import Column, String, Integer, DateTime
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class MediaAsset(Base):
    """A single uploadable media object attached to a question (item).

    Lifecycle: created as ``pending`` on POST /upload (with a presigned target
    URL), flipped to ``uploaded`` on POST /{id}/confirm once the client has
    pushed the bytes directly to storage.
    """
    __tablename__ = "media_assets"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    item_id = Column(String, nullable=False, index=True)
    kind = Column(String, nullable=False)  # image | audio | video
    status = Column(String, nullable=False, default="pending")  # pending | uploaded
    url = Column(String, nullable=False)  # public/presigned GET url
    content_type = Column(String, nullable=True)
    bytes = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
