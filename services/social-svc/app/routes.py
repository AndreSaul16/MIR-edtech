from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from datetime import datetime

from app.database import get_db
from app.models import (
    StudyGroup,
    GroupMembership,
    GroupGoal,
    GroupMessage,
    ForumThread,
    ForumReply,
)
from app.goals import aggregate_goal_progress
from app.schemas import (
    GroupCreate,
    GroupOut,
    MembershipAction,
    MembershipOut,
    GoalCreate,
    GoalOut,
    GoalProgressOut,
    MessageCreate,
    MessageOut,
    FeedEntry,
    ThreadCreate,
    ThreadOut,
    ReplyCreate,
    ReplyOut,
    VoteRequest,
)

router = APIRouter()


async def _member_count(db: AsyncSession, group_id: str) -> int:
    result = await db.execute(
        select(func.count(GroupMembership.id)).where(
            GroupMembership.group_id == group_id
        )
    )
    return int(result.scalar() or 0)


async def _get_group_or_404(db: AsyncSession, group_id: str) -> StudyGroup:
    result = await db.execute(select(StudyGroup).where(StudyGroup.id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Grupo no encontrado")
    return group


def _goal_out(goal: GroupGoal) -> GoalOut:
    contribs = goal.contributions or {}
    progress = aggregate_goal_progress(contribs, goal.target_value)
    return GoalOut(
        id=goal.id,
        group_id=goal.group_id,
        title=goal.title,
        target_value=goal.target_value,
        contributions=contribs,
        created_at=goal.created_at,
        progress=GoalProgressOut(
            current_value=progress.current_value,
            target_value=progress.target_value,
            percent_complete=progress.percent_complete,
            completed=progress.completed,
            contributor_count=progress.contributor_count,
        ),
    )


# --- Groups CRUD ---
@router.post("/groups", response_model=GroupOut, status_code=201)
async def create_group(payload: GroupCreate, db: AsyncSession = Depends(get_db)):
    group = StudyGroup(
        name=payload.name, description=payload.description, owner_id=payload.owner_id
    )
    db.add(group)
    await db.flush()
    # El creador se une automáticamente como owner.
    db.add(GroupMembership(group_id=group.id, user_id=payload.owner_id, role="owner"))
    await db.commit()
    await db.refresh(group)
    out = GroupOut.model_validate(group)
    out.member_count = 1
    return out


@router.get("/groups", response_model=list[GroupOut])
async def list_groups(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(StudyGroup).order_by(StudyGroup.created_at.desc()))
    groups = list(result.scalars().all())
    out: list[GroupOut] = []
    for g in groups:
        item = GroupOut.model_validate(g)
        item.member_count = await _member_count(db, g.id)
        out.append(item)
    return out


@router.get("/groups/{group_id}", response_model=GroupOut)
async def get_group(group_id: str, db: AsyncSession = Depends(get_db)):
    group = await _get_group_or_404(db, group_id)
    out = GroupOut.model_validate(group)
    out.member_count = await _member_count(db, group_id)
    return out


@router.post("/groups/{group_id}/join", response_model=MembershipOut, status_code=201)
async def join_group(
    group_id: str, payload: MembershipAction, db: AsyncSession = Depends(get_db)
):
    await _get_group_or_404(db, group_id)
    existing = await db.execute(
        select(GroupMembership).where(
            and_(
                GroupMembership.group_id == group_id,
                GroupMembership.user_id == payload.user_id,
            )
        )
    )
    membership = existing.scalar_one_or_none()
    if membership:
        return membership
    membership = GroupMembership(group_id=group_id, user_id=payload.user_id)
    db.add(membership)
    await db.commit()
    await db.refresh(membership)
    return membership


@router.post("/groups/{group_id}/leave", status_code=204)
async def leave_group(
    group_id: str, payload: MembershipAction, db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(GroupMembership).where(
            and_(
                GroupMembership.group_id == group_id,
                GroupMembership.user_id == payload.user_id,
            )
        )
    )
    membership = result.scalar_one_or_none()
    if not membership:
        raise HTTPException(status_code=404, detail="Membresia no encontrada")
    await db.delete(membership)
    await db.commit()
    return None


# --- Feed ---
@router.get("/groups/{group_id}/feed", response_model=list[FeedEntry])
async def group_feed(group_id: str, db: AsyncSession = Depends(get_db)):
    """Cooperative activity feed: recent messages + goals (newest first)."""
    await _get_group_or_404(db, group_id)
    entries: list[FeedEntry] = []

    msgs = await db.execute(
        select(GroupMessage)
        .where(GroupMessage.group_id == group_id)
        .order_by(GroupMessage.created_at.desc())
        .limit(50)
    )
    for m in msgs.scalars().all():
        entries.append(
            FeedEntry(
                kind="message",
                ref_id=m.id,
                actor_id=m.user_id,
                summary=m.body[:140],
                created_at=m.created_at,
            )
        )

    goals = await db.execute(
        select(GroupGoal)
        .where(GroupGoal.group_id == group_id)
        .order_by(GroupGoal.created_at.desc())
        .limit(50)
    )
    for g in goals.scalars().all():
        prog = aggregate_goal_progress(g.contributions or {}, g.target_value)
        entries.append(
            FeedEntry(
                kind="goal",
                ref_id=g.id,
                actor_id="group",
                summary=f"Meta '{g.title}': {prog.percent_complete}%",
                created_at=g.created_at,
            )
        )

    entries.sort(key=lambda e: e.created_at, reverse=True)
    return entries


# --- Goals ---
@router.post("/groups/{group_id}/goals", response_model=GoalOut, status_code=201)
async def create_goal(
    group_id: str, payload: GoalCreate, db: AsyncSession = Depends(get_db)
):
    await _get_group_or_404(db, group_id)
    goal = GroupGoal(
        group_id=group_id,
        title=payload.title,
        target_value=payload.target_value,
        contributions=payload.contributions,
    )
    db.add(goal)
    await db.commit()
    await db.refresh(goal)
    return _goal_out(goal)


@router.get("/groups/{group_id}/goals", response_model=list[GoalOut])
async def list_goals(group_id: str, db: AsyncSession = Depends(get_db)):
    await _get_group_or_404(db, group_id)
    result = await db.execute(
        select(GroupGoal)
        .where(GroupGoal.group_id == group_id)
        .order_by(GroupGoal.created_at.desc())
    )
    return [_goal_out(g) for g in result.scalars().all()]


# --- Messages ---
@router.post("/groups/{group_id}/messages", response_model=MessageOut, status_code=201)
async def post_message(
    group_id: str, payload: MessageCreate, db: AsyncSession = Depends(get_db)
):
    await _get_group_or_404(db, group_id)
    msg = GroupMessage(group_id=group_id, user_id=payload.user_id, body=payload.body)
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return msg


@router.get("/groups/{group_id}/messages", response_model=list[MessageOut])
async def list_messages(group_id: str, db: AsyncSession = Depends(get_db)):
    await _get_group_or_404(db, group_id)
    result = await db.execute(
        select(GroupMessage)
        .where(GroupMessage.group_id == group_id)
        .order_by(GroupMessage.created_at.asc())
    )
    return list(result.scalars().all())


# --- Forum ---
@router.post("/forum/threads", response_model=ThreadOut, status_code=201)
async def create_thread(payload: ThreadCreate, db: AsyncSession = Depends(get_db)):
    thread = ForumThread(
        title=payload.title,
        body=payload.body,
        author_id=payload.author_id,
        specialty=payload.specialty,
    )
    db.add(thread)
    await db.commit()
    await db.refresh(thread)
    return thread


@router.get("/forum/threads", response_model=list[ThreadOut])
async def list_threads(
    specialty: str | None = None, db: AsyncSession = Depends(get_db)
):
    query = select(ForumThread).order_by(ForumThread.created_at.desc())
    if specialty:
        query = query.where(ForumThread.specialty == specialty)
    result = await db.execute(query)
    return list(result.scalars().all())


@router.post(
    "/forum/threads/{thread_id}/replies", response_model=ReplyOut, status_code=201
)
async def create_reply(
    thread_id: str, payload: ReplyCreate, db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(ForumThread).where(ForumThread.id == thread_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Hilo no encontrado")
    reply = ForumReply(
        thread_id=thread_id, author_id=payload.author_id, body=payload.body
    )
    db.add(reply)
    await db.commit()
    await db.refresh(reply)
    return reply


@router.post("/forum/replies/{reply_id}/vote", response_model=ReplyOut)
async def vote_reply(
    reply_id: str, payload: VoteRequest, db: AsyncSession = Depends(get_db)
):
    """Helpfulness vote (not a competitive score)."""
    result = await db.execute(select(ForumReply).where(ForumReply.id == reply_id))
    reply = result.scalar_one_or_none()
    if not reply:
        raise HTTPException(status_code=404, detail="Respuesta no encontrada")
    delta = 1 if payload.value >= 0 else -1
    reply.votes = (reply.votes or 0) + delta
    await db.commit()
    await db.refresh(reply)
    return reply


@router.get("/health")
async def health():
    return {"status": "ok", "service": "social-svc"}
