from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from datetime import datetime

from app.database import get_db
from app.models import SearchableItem, UserActivity
from app.ranking import rank
from app.schemas import (
    IndexRequest,
    SearchableItemOut,
    SearchResponse,
    SearchHit,
    SuggestResponse,
    Suggestion,
    SpecialtyCount,
    ContinueItem,
)

router = APIRouter()


def _document_text(item: SearchableItem) -> str:
    tags = " ".join(item.tags or [])
    return f"{item.stem} {tags}"


@router.post("/index", response_model=SearchableItemOut, status_code=201)
async def index_item(payload: IndexRequest, db: AsyncSession = Depends(get_db)):
    """Ingest/upsert a searchable item (item or forum thread)."""
    result = await db.execute(
        select(SearchableItem).where(SearchableItem.item_id == payload.item_id)
    )
    item = result.scalar_one_or_none()

    if item:
        item.specialty = payload.specialty
        item.difficulty = payload.difficulty
        item.source = payload.source
        item.stem = payload.stem
        item.tags = payload.tags
        item.indexed_at = datetime.utcnow()
    else:
        item = SearchableItem(
            item_id=payload.item_id,
            specialty=payload.specialty,
            difficulty=payload.difficulty,
            source=payload.source,
            stem=payload.stem,
            tags=payload.tags,
        )
        db.add(item)

    await db.commit()
    await db.refresh(item)
    return item


@router.get("/search", response_model=SearchResponse)
async def search(
    q: str = Query(..., min_length=1),
    specialty: str | None = Query(None),
    difficulty: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Full-text search with Python-side relevance ranking (SQLite-safe).

    Candidate rows are narrowed with cheap filters (specialty/difficulty and a
    portable ILIKE prefilter), then ranked in Python via BM25-lite so behaviour
    is identical on Postgres and SQLite.
    """
    query = select(SearchableItem)
    if specialty:
        query = query.where(SearchableItem.specialty == specialty)
    if difficulty:
        query = query.where(SearchableItem.difficulty == difficulty)

    result = await db.execute(query)
    candidates = list(result.scalars().all())

    documents = [{"id": c.item_id, "text": _document_text(c)} for c in candidates]
    ranked = rank(q, documents)

    by_id = {c.item_id: c for c in candidates}
    hits: list[SearchHit] = []
    for scored in ranked[:limit]:
        item = by_id[scored.doc_id]
        hits.append(
            SearchHit(
                item_id=item.item_id,
                specialty=item.specialty,
                difficulty=item.difficulty,
                source=item.source,
                stem=item.stem,
                tags=item.tags or [],
                score=round(scored.score, 4),
            )
        )

    return SearchResponse(query=q, total=len(hits), results=hits)


@router.get("/search/suggest", response_model=SuggestResponse)
async def suggest(
    q: str = Query(..., min_length=1),
    limit: int = Query(10, ge=1, le=25),
    db: AsyncSession = Depends(get_db),
):
    """Autocomplete: portable ILIKE prefix/substring match over the stem."""
    pattern = f"%{q.lower()}%"
    result = await db.execute(
        select(SearchableItem)
        .where(
            or_(
                func.lower(SearchableItem.stem).like(pattern),
                func.lower(SearchableItem.specialty).like(pattern),
            )
        )
        .limit(limit)
    )
    items = list(result.scalars().all())
    suggestions = [Suggestion(text=i.stem, item_id=i.item_id) for i in items]
    return SuggestResponse(query=q, suggestions=suggestions)


@router.get("/browse/specialties", response_model=list[SpecialtyCount])
async def browse_specialties(db: AsyncSession = Depends(get_db)):
    """List indexed specialties with their item counts (descending)."""
    result = await db.execute(
        select(SearchableItem.specialty, func.count(SearchableItem.id))
        .group_by(SearchableItem.specialty)
        .order_by(func.count(SearchableItem.id).desc())
    )
    return [SpecialtyCount(specialty=row[0], count=row[1]) for row in result.all()]


@router.get("/me/continue", response_model=list[ContinueItem])
async def continue_items(
    user_id: str = Query(...),
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    """Most-recent items a user interacted with (placeholder resume feed).

    Reads the local UserActivity trail; will be superseded by session-svc
    events. Returns empty for users with no recorded activity.
    """
    result = await db.execute(
        select(UserActivity)
        .where(UserActivity.user_id == user_id)
        .order_by(UserActivity.last_seen_at.desc())
        .limit(limit)
    )
    rows = list(result.scalars().all())
    return [
        ContinueItem(
            item_id=r.item_id, specialty=r.specialty, last_seen_at=r.last_seen_at
        )
        for r in rows
    ]


@router.get("/health")
async def health():
    return {"status": "ok", "service": "search-svc"}
