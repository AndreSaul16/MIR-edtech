from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AnatomyModelRow
from app.schemas import AnatomyModelOut

router = APIRouter()


def _to_out(row: AnatomyModelRow) -> AnatomyModelOut:
    """Reconstruye el schema de salida desde la fila (JSON en camelCase)."""
    return AnatomyModelOut.model_validate(
        {
            "id": row.id,
            "name": row.name,
            "description": row.description,
            "url": row.url,
            "lodUrl": row.lod_url,
            "layers": row.layers or [],
            "structures": row.structures or [],
            "primitives": row.primitives or [],
            "initialCamera": row.initial_camera or {},
        }
    )


@router.get("/models", response_model=list[AnatomyModelOut])
async def list_models(db: AsyncSession = Depends(get_db)):
    """Catálogo completo de modelos anatómicos 3D."""
    result = await db.execute(select(AnatomyModelRow))
    rows = list(result.scalars().all())
    return [_to_out(r) for r in rows]


@router.get("/models/{model_id}", response_model=AnatomyModelOut)
async def get_model(model_id: str, db: AsyncSession = Depends(get_db)):
    """Devuelve un modelo por id o 404 si no existe."""
    row = await db.get(AnatomyModelRow, model_id)
    if row is None:
        raise HTTPException(status_code=404, detail="anatomy model not found")
    return _to_out(row)


@router.get("/health")
async def health():
    return {"status": "healthy", "service": "anatomy-svc"}
