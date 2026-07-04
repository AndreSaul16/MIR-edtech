from fastapi import APIRouter, HTTPException, BackgroundTasks, Query
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from app.models import NotificationType, NotificationPriority, NotificationChannel

router = APIRouter()

# In-memory stores (replace with PostgreSQL in production)
notifications: dict[str, list[dict]] = {}  # user_id -> [notifications]
user_preferences: dict[str, dict] = {}  # user_id -> {channels, quiet_hours}

class NotificationCreate(BaseModel):
    user_id: str
    type: NotificationType
    title: str
    body: str
    priority: NotificationPriority = NotificationPriority.MEDIUM
    channels: List[NotificationChannel] = Field(default=[NotificationChannel.IN_APP])
    metadata: dict = Field(default_factory=dict)

class NotificationOut(BaseModel):
    id: str
    user_id: str
    type: NotificationType
    title: str
    body: str
    priority: NotificationPriority
    channels: List[NotificationChannel]
    read: bool = False
    created_at: str

class PreferencesUpdate(BaseModel):
    channels: List[NotificationChannel] = Field(default=[NotificationChannel.IN_APP])
    quiet_hours_start: Optional[str] = None  # "22:00"
    quiet_hours_end: Optional[str] = None    # "07:00"
    streak_reminders: bool = True
    xp_milestones: bool = True
    study_reminders: bool = True

@router.post("/send", response_model=NotificationOut, status_code=201)
async def send_notification(notif: NotificationCreate):
    if notif.user_id not in notifications:
        notifications[notif.user_id] = []
    
    from uuid import uuid4
    entry = {
        "id": str(uuid4()),
        "user_id": notif.user_id,
        "type": notif.type,
        "title": notif.title,
        "body": notif.body,
        "priority": notif.priority,
        "channels": [ch.value for ch in notif.channels],
        "read": False,
        "created_at": datetime.utcnow().isoformat(),
        "metadata": notif.metadata,
    }
    notifications[notif.user_id].append(entry)
    
    # In production: dispatch to push service (FCM/APNs), email (SMTP/Resend), and in-app WebSocket
    # For now, just store and return
    return entry

@router.get("/{user_id}", response_model=List[NotificationOut])
async def list_notifications(
    user_id: str,
    unread_only: bool = Query(False),
    limit: int = Query(50, le=200),
):
    user_notifs = notifications.get(user_id, [])
    if unread_only:
        user_notifs = [n for n in user_notifs if not n.get("read", False)]
    return sorted(user_notifs, key=lambda n: n["created_at"], reverse=True)[:limit]

@router.put("/{user_id}/read-all")
async def mark_all_read(user_id: str):
    if user_id in notifications:
        for n in notifications[user_id]:
            n["read"] = True
    return {"status": "ok", "marked": len(notifications.get(user_id, []))}

@router.put("/{user_id}/preferences")
async def update_preferences(user_id: str, prefs: PreferencesUpdate):
    user_preferences[user_id] = prefs.model_dump()
    return user_preferences[user_id]

@router.get("/{user_id}/preferences")
async def get_preferences(user_id: str):
    if user_id not in user_preferences:
        return PreferencesUpdate().model_dump()
    return user_preferences[user_id]

@router.get("/health")
async def health():
    return {"status": "ok", "service": "notification-svc"}
