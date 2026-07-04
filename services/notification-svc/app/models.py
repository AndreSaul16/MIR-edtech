from enum import Enum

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
