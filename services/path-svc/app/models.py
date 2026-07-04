from sqlalchemy import Column, String, Float, Integer, DateTime, JSON, ForeignKey
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class LearningPath(Base):
    __tablename__ = "learning_paths"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    title = Column(String, nullable=False)
    specialty = Column(String, nullable=False, index=True)
    description = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class LearningPathModule(Base):
    __tablename__ = "learning_path_modules"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    path_id = Column(String, ForeignKey("learning_paths.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    concept_tags = Column(JSON, default=list)          # list[str]
    prerequisites = Column(JSON, default=list)          # list[module_id]
    estimated_minutes = Column(Integer, default=60)
    order_index = Column(Integer, default=0)


class LearningPathItem(Base):
    __tablename__ = "learning_path_items"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    module_id = Column(String, ForeignKey("learning_path_modules.id"), nullable=False, index=True)
    item_id = Column(String, nullable=False)            # reference to a question/item
    order_index = Column(Integer, default=0)


class UserPathProgress(Base):
    __tablename__ = "user_path_progress"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    path_id = Column(String, ForeignKey("learning_paths.id"), nullable=False, index=True)
    completed_modules = Column(JSON, default=list)      # list[module_id]
    enrolled_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
