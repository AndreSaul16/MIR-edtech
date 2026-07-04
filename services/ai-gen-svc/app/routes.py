from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.generation import generate_case
from app.models import AIGenerationJob
from app.schemas import GenerateCaseRequest, GeneratedCase, JobOut

router = APIRouter()


def _job_to_out(job: AIGenerationJob) -> JobOut:
    return JobOut(
        job_id=job.id,
        status=job.status,
        type=job.type,
        cod_passes=job.cod_passes,
        cove_verified=job.cove_verified,
        ai_model=job.ai_model,
        items=[GeneratedCase(**c) for c in (job.result_items or [])],
        created_at=job.created_at,
        completed_at=job.completed_at,
    )


@router.post("/generate-case", response_model=JobOut, status_code=201)
async def generate_case_endpoint(body: GenerateCaseRequest, db: AsyncSession = Depends(get_db)):
    """Genera `count` casos clínicos vía CoD+CoVe y persiste el job.

    La generación es síncrona (el fallback determinista es instantáneo); con un
    LLM real este endpoint devolvería 202 + job encolado. Los casos quedan en
    estado 'draft' para la cola de revisión médica.
    """
    if body.count > settings.MAX_COUNT:
        raise HTTPException(status_code=422, detail=f"count máximo = {settings.MAX_COUNT}")

    params = body.model_dump()
    job = AIGenerationJob(
        type=body.type, user_id=body.user_id, status="generating", params=params
    )
    db.add(job)
    await db.flush()

    try:
        cases = [generate_case(params) for _ in range(body.count)]
    except Exception as e:  # pragma: no cover - defensivo
        job.status = "failed"
        job.error = str(e)
        await db.commit()
        raise HTTPException(status_code=500, detail=f"Error de generación: {e}")

    job.result_items = cases
    job.cod_passes = cases[0]["cod_passes"] if cases else None
    job.cove_verified = all(c["cove_verified"] for c in cases) if cases else None
    job.ai_model = cases[0]["ai_model"] if cases else None
    job.status = "completed"
    job.completed_at = datetime.utcnow()
    await db.commit()
    await db.refresh(job)
    return _job_to_out(job)


@router.get("/generation-jobs/{job_id}", response_model=JobOut)
async def get_job(job_id: str, db: AsyncSession = Depends(get_db)):
    job = (await db.execute(select(AIGenerationJob).where(AIGenerationJob.id == job_id))).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job no encontrado")
    return _job_to_out(job)


@router.get("/health")
async def health():
    return {"status": "healthy", "service": "ai-gen-svc"}
