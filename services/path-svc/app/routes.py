from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import (
    LearningPath,
    LearningPathModule,
    UserPathProgress,
)
from app.planner import generate_study_plan
from app.schemas import (
    EnrollOut,
    ModuleOut,
    PathDetail,
    PathIn,
    PathOut,
    StudyPlanResponse,
    StudyPlanWeek,
)

router = APIRouter()


def _module_to_dict(m: LearningPathModule) -> dict:
    return {
        "id": m.id,
        "title": m.title,
        "concept_tags": m.concept_tags or [],
        "prerequisites": m.prerequisites or [],
        "estimated_minutes": m.estimated_minutes,
        "order_index": m.order_index,
    }


@router.post("/paths", response_model=PathDetail, status_code=201)
async def create_path(payload: PathIn, db: AsyncSession = Depends(get_db)):
    path = LearningPath(
        title=payload.title,
        specialty=payload.specialty,
        description=payload.description,
    )
    db.add(path)
    await db.flush()  # assign path.id

    modules: list[LearningPathModule] = []
    for m in payload.modules:
        mod = LearningPathModule(
            path_id=path.id,
            title=m.title,
            concept_tags=m.concept_tags,
            prerequisites=m.prerequisites,
            estimated_minutes=m.estimated_minutes,
            order_index=m.order_index,
        )
        db.add(mod)
        modules.append(mod)

    await db.commit()
    await db.refresh(path)
    for mod in modules:
        await db.refresh(mod)

    return PathDetail(
        **PathOut.model_validate(path).model_dump(),
        modules=[ModuleOut.model_validate(mod) for mod in modules],
    )


@router.get("/paths", response_model=list[PathOut])
async def list_paths(
    specialty: str = Query(None),
    db: AsyncSession = Depends(get_db),
):
    q = select(LearningPath)
    if specialty:
        q = q.where(LearningPath.specialty == specialty)
    rows = list((await db.execute(q)).scalars().all())
    return [PathOut.model_validate(r) for r in rows]


@router.get("/paths/{path_id}", response_model=PathDetail)
async def get_path(path_id: str, db: AsyncSession = Depends(get_db)):
    path = await db.get(LearningPath, path_id)
    if path is None:
        raise HTTPException(status_code=404, detail="Path no encontrado")
    mods = list(
        (
            await db.execute(
                select(LearningPathModule).where(LearningPathModule.path_id == path_id)
            )
        )
        .scalars()
        .all()
    )
    mods.sort(key=lambda m: (m.order_index, m.id))
    return PathDetail(
        **PathOut.model_validate(path).model_dump(),
        modules=[ModuleOut.model_validate(m) for m in mods],
    )


@router.post("/paths/{path_id}/enroll", response_model=EnrollOut, status_code=201)
async def enroll(
    path_id: str,
    user_id: str = Query(...),
    db: AsyncSession = Depends(get_db),
):
    path = await db.get(LearningPath, path_id)
    if path is None:
        raise HTTPException(status_code=404, detail="Path no encontrado")

    existing = (
        await db.execute(
            select(UserPathProgress).where(
                UserPathProgress.user_id == user_id,
                UserPathProgress.path_id == path_id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        return EnrollOut.model_validate(existing)

    prog = UserPathProgress(user_id=user_id, path_id=path_id, completed_modules=[])
    db.add(prog)
    await db.commit()
    await db.refresh(prog)
    return EnrollOut.model_validate(prog)


@router.get("/me/paths", response_model=list[EnrollOut])
async def my_paths(user_id: str = Query(...), db: AsyncSession = Depends(get_db)):
    rows = list(
        (
            await db.execute(
                select(UserPathProgress).where(UserPathProgress.user_id == user_id)
            )
        )
        .scalars()
        .all()
    )
    return [EnrollOut.model_validate(r) for r in rows]


@router.get("/me/study-plan", response_model=StudyPlanResponse)
async def study_plan(
    user_id: str = Query(...),
    minutes_per_week: int = Query(300, ge=30),
    weeks: int = Query(4, ge=1, le=52),
    db: AsyncSession = Depends(get_db),
):
    """Weekly plan combining enrolled paths' modules, prioritised by gaps.

    Gaps are computed from module concept-tags weighted by how many enrolled
    paths reference them (a lightweight local proxy; dkt-svc would supply real
    p_mastery gaps in production)."""
    enrollments = list(
        (
            await db.execute(
                select(UserPathProgress).where(UserPathProgress.user_id == user_id)
            )
        )
        .scalars()
        .all()
    )
    if not enrollments:
        return StudyPlanResponse(user_id=user_id, weeks=[])

    completed: set[str] = set()
    modules: list[dict] = []
    tag_freq: dict[str, int] = defaultdict(int)
    for enr in enrollments:
        completed.update(enr.completed_modules or [])
        mods = list(
            (
                await db.execute(
                    select(LearningPathModule).where(
                        LearningPathModule.path_id == enr.path_id
                    )
                )
            )
            .scalars()
            .all()
        )
        for m in mods:
            modules.append(_module_to_dict(m))
            for t in (m.concept_tags or []):
                tag_freq[t] += 1

    # Local gap proxy: normalize tag frequency to [0,1].
    max_freq = max(tag_freq.values(), default=1)
    gaps = {t: f / max_freq for t, f in tag_freq.items()}

    plan = generate_study_plan(
        modules,
        completed=completed,
        gaps=gaps,
        minutes_per_week=minutes_per_week,
        weeks=weeks,
    )
    return StudyPlanResponse(
        user_id=user_id,
        weeks=[StudyPlanWeek(**w) for w in plan],
    )


@router.get("/health")
async def health():
    return {"status": "ok", "service": "path-svc"}
