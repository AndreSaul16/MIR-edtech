from sqlalchemy import Column, String, Integer, DateTime, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
from uuid import uuid4


class Base(DeclarativeBase):
    pass


class StudyGroup(Base):
    """A cooperative study group (ADR-010: collaborative, NOT competitive)."""
    __tablename__ = "study_groups"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    owner_id = Column(String, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class GroupMembership(Base):
    __tablename__ = "group_memberships"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    group_id = Column(String, nullable=False, index=True)
    user_id = Column(String, nullable=False, index=True)
    role = Column(String, default="member")  # owner | member
    joined_at = Column(DateTime, default=datetime.utcnow)


class GroupGoal(Base):
    """A shared, cooperative goal.

    Progress is the SUM of every member's contribution (ADR-010): there is no
    per-member ranking, only the group's aggregate toward ``target_value``.
    Contributions are kept as a ``{user_id: amount}`` map.
    """
    __tablename__ = "group_goals"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    group_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=False)
    target_value = Column(Integer, nullable=False, default=0)
    contributions = Column(JSON, default=dict)  # {user_id: amount}
    created_at = Column(DateTime, default=datetime.utcnow)


class GroupMessage(Base):
    __tablename__ = "group_messages"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    group_id = Column(String, nullable=False, index=True)
    user_id = Column(String, nullable=False)
    body = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class ForumThread(Base):
    __tablename__ = "forum_threads"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    title = Column(String, nullable=False)
    body = Column(String, nullable=False)
    author_id = Column(String, nullable=False, index=True)
    specialty = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class ForumReply(Base):
    __tablename__ = "forum_replies"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    thread_id = Column(String, nullable=False, index=True)
    author_id = Column(String, nullable=False)
    body = Column(String, nullable=False)
    votes = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
