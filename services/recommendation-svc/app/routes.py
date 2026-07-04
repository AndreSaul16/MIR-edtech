from collections import defaultdict

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import ItemFeature, UserSignal
from app.recommender import (
    collaborative_scores,
    content_based_scores,
    gap_scores,
    hybrid_recommend,
    jaccard_similarity,
)
from app.schemas import (
    NextResponse,
    Recommendation,
    RelatedResponse,
    SignalIn,
    SignalOut,
)

router = APIRouter()


async def _fetch_dkt_gaps(user_id: str) -> dict[str, float] | None:
    """Best-effort call to algorithm/dkt-svc for domain gaps. Returns None on
    any failure so the caller can fall back to locally-computed gaps."""
    url = f"{settings.ALGORITHM_SVC_URL}/api/v1/algorithm/gaps"
    try:
        async with httpx.AsyncClient(timeout=settings.ALGORITHM_SVC_TIMEOUT) as client:
            resp = await client.get(url, params={"user_id": user_id})
            resp.raise_for_status()
            data = resp.json()
            gaps = data.get("gaps", data)
            if isinstance(gaps, dict):
                return {str(k): float(v) for k, v in gaps.items()}
    except Exception:
        return None
    return None


@router.post("/signals", response_model=SignalOut, status_code=201)
async def ingest_signal(signal: SignalIn, db: AsyncSession = Depends(get_db)):
    """Ingest a response event and upsert the item's content features."""
    row = UserSignal(**signal.model_dump())
    db.add(row)

    feat = await db.get(ItemFeature, signal.item_id)
    if feat is None:
        db.add(
            ItemFeature(
                item_id=signal.item_id,
                specialty=signal.specialty,
                concept_tags=signal.concept_tags,
            )
        )
    else:
        if signal.specialty:
            feat.specialty = signal.specialty
        if signal.concept_tags:
            feat.concept_tags = signal.concept_tags

    await db.commit()
    await db.refresh(row)
    return row


@router.get("/recommendations/next", response_model=NextResponse)
async def next_items(
    user_id: str = Query(...),
    top_n: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    """What to study next: hybrid fusion of content-based + CF + domain gaps."""
    all_signals = list((await db.execute(select(UserSignal))).scalars().all())
    features = list((await db.execute(select(ItemFeature))).scalars().all())

    # Build interaction map for CF and the user's own history.
    interactions: dict[str, set[str]] = defaultdict(set)
    user_tags: list[str] = []
    seen: set[str] = set()
    local_domain_errors: dict[str, list[int]] = defaultdict(lambda: [0, 0])  # dom -> [wrong, total]
    for s in all_signals:
        interactions[s.user_id].add(s.item_id)
        if s.user_id == user_id:
            seen.add(s.item_id)
            user_tags.extend(s.concept_tags or [])
            if s.specialty:
                local_domain_errors[s.specialty][1] += 1
                if not s.correct:
                    local_domain_errors[s.specialty][0] += 1

    candidate_tags = {f.item_id: (f.concept_tags or []) for f in features}
    item_domains = {f.item_id: (f.specialty or "") for f in features}

    content = content_based_scores(user_tags, candidate_tags, metric="jaccard")
    collab = collaborative_scores(user_id, interactions)

    dkt_gaps = await _fetch_dkt_gaps(user_id)
    if dkt_gaps is not None:
        gaps_source = "algorithm-svc"
        gaps = dkt_gaps
    else:
        gaps_source = "local"
        gaps = {
            dom: (wrong / total if total else 0.0)
            for dom, (wrong, total) in local_domain_errors.items()
        }
    gap_map = gap_scores(item_domains, gaps)

    ranked = hybrid_recommend(content, collab, gap_map, top_n=top_n, exclude=seen)
    return NextResponse(
        user_id=user_id,
        recommendations=[Recommendation(item_id=i, score=round(s, 6)) for i, s in ranked],
        gaps_source=gaps_source,
    )


@router.get("/items/{item_id}/related", response_model=RelatedResponse)
async def related_items(
    item_id: str,
    top_n: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    """Content-based nearest neighbours of an item by concept-tag overlap."""
    target = await db.get(ItemFeature, item_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Item no encontrado")

    others = list((await db.execute(select(ItemFeature))).scalars().all())
    target_tags = set(target.concept_tags or [])
    scored = [
        (f.item_id, jaccard_similarity(target_tags, set(f.concept_tags or [])))
        for f in others
        if f.item_id != item_id
    ]
    scored.sort(key=lambda kv: (-kv[1], kv[0]))
    return RelatedResponse(
        item_id=item_id,
        related=[Recommendation(item_id=i, score=round(s, 6)) for i, s in scored[:top_n]],
    )


@router.get("/health")
async def health():
    return {"status": "ok", "service": "recommendation-svc"}
