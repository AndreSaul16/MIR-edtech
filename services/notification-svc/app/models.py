from enum import Enum
from sqlalchemy import Column, String, Boolean, JSON
from sqlalchemy.orm import DeclarativeBase
from uuid import uuid4


class NotificationType(str, Enum):
    STREAK_REMINDER = "streak_reminder"
    XP_MILESTONE = "xp_milestone"
    BADGE_EARNED = "badge_earned"
    LEVEL_UP = "level_up"
    STUDY_REMINDER = "study_reminder"
    FATIGUE_WARNING = "fatigue_warning"
    MULTIPLAYER_INVITE = "multiplayer_invite"
    SYSTEM_ANNOUNCEMENT = "system_announcement"


class NotificationPriority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class NotificationChannel(str, Enum):
    PUSH = "push"
    EMAIL = "email"
    IN_APP = "in_app"


class Base(DeclarativeBase):
    pass


class NotificationDB(Base):
    __tablename__ = "notifications"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    type = Column(String, nullable=False)
    title = Column(String, nullable=False)
    body = Column(String, nullable=False)
    priority = Column(String, nullable=False, default=NotificationPriority.MEDIUM.value)
    channels = Column(JSON, default=list)  # list[str]
    read = Column(Boolean, default=False, nullable=False)
    created_at = Column(String, nullable=False, index=True)  # ISO 8601 UTC
    extra = Column("metadata", JSON, default=dict)  # column name "metadata"


class PreferencesDB(Base):
    __tablename__ = "notification_preferences"

    user_id = Column(String, primary_key=True)
    channels = Column(JSON, default=list)
    quiet_hours_start = Column(String, nullable=True)
    quiet_hours_end = Column(String, nullable=True)
    streak_reminders = Column(Boolean, default=True)
    xp_milestones = Column(Boolean, default=True)
    study_reminders = Column(Boolean, default=True)
