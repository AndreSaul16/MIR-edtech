from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from uuid import uuid4
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.models import (
    NotificationDB, PreferencesDB,
    NotificationType, NotificationPriority, NotificationChannel,
)

router = APIRouter()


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


def _to_out(n: NotificationDB) -> NotificationOut:
    return NotificationOut(
        id=n.id,
        user_id=n.user_id,
        type=n.type,
        title=n.title,
        body=n.body,
        priority=n.priority,
        channels=n.channels or [],
        read=n.read,
        created_at=n.created_at,
    )


@router.post("/send", response_model=NotificationOut, status_code=201)
async def send_notification(notif: NotificationCreate, db: AsyncSession = Depends(get_db)):
    entry = NotificationDB(
        id=str(uuid4()),
        user_id=notif.user_id,
        type=notif.type.value,
        title=notif.title,
        body=notif.body,
        priority=notif.priority.value,
        channels=[ch.value for ch in notif.channels],
        read=False,
        created_at=datetime.utcnow().isoformat(),
        extra=notif.metadata,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    # In production: dispatch to push (FCM/APNs), email (SMTP/Resend), in-app WebSocket.
    return _to_out(entry)


@router.get("/health")
async def health():
    return {"status": "ok", "service": "notification-svc"}


@router.get("/{user_id}", response_model=List[NotificationOut])
async def list_notifications(
    user_id: str,
    unread_only: bool = Query(False),
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
):
    query = select(NotificationDB).where(NotificationDB.user_id == user_id)
    if unread_only:
        query = query.where(NotificationDB.read == False)  # noqa: E712
    query = query.order_by(NotificationDB.created_at.desc()).limit(limit)
    result = await db.execute(query)
    return [_to_out(n) for n in result.scalars().all()]


@router.put("/{user_id}/read-all")
async def mark_all_read(user_id: str, db: AsyncSession = Depends(get_db)):
    count_result = await db.execute(
        select(NotificationDB).where(NotificationDB.user_id == user_id)
    )
    total = len(count_result.scalars().all())
    await db.execute(
        update(NotificationDB).where(NotificationDB.user_id == user_id).values(read=True)
    )
    await db.commit()
    return {"status": "ok", "marked": total}


@router.put("/{user_id}/preferences")
async def update_preferences(user_id: str, prefs: PreferencesUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(PreferencesDB).where(PreferencesDB.user_id == user_id))
    row = result.scalar_one_or_none()
    if row is None:
        row = PreferencesDB(user_id=user_id)
        db.add(row)
    row.channels = [ch.value for ch in prefs.channels]
    row.quiet_hours_start = prefs.quiet_hours_start
    row.quiet_hours_end = prefs.quiet_hours_end
    row.streak_reminders = prefs.streak_reminders
    row.xp_milestones = prefs.xp_milestones
    row.study_reminders = prefs.study_reminders
    await db.commit()
    await db.refresh(row)
    return prefs.model_dump()


@router.get("/{user_id}/preferences")
async def get_preferences(user_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(PreferencesDB).where(PreferencesDB.user_id == user_id))
    row = result.scalar_one_or_none()
    if row is None:
        return PreferencesUpdate().model_dump()
    return PreferencesUpdate(
        channels=row.channels or [NotificationChannel.IN_APP.value],
        quiet_hours_start=row.quiet_hours_start,
        quiet_hours_end=row.quiet_hours_end,
        streak_reminders=row.streak_reminders,
        xp_milestones=row.xp_milestones,
        study_reminders=row.study_reminders,
    ).model_dump()
