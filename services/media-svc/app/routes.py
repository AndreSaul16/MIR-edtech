from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime
from uuid import uuid4

from app.database import get_db
from app.models import MediaAsset
from app.config import settings
from app.storage import StorageBackend, LocalStorageBackend
from app.processing import ImageProcessor, NoopImageProcessor
from app.schemas import (
    UploadRequest,
    UploadResponse,
    ConfirmRequest,
    MediaAssetOut,
)

router = APIRouter()

_ALLOWED_KINDS = {"image", "audio", "video"}

# Backends por defecto (fallback local/no-op). Sustituibles en producción por
# S3/GCS y un transcodificador real de imágenes.
storage: StorageBackend = LocalStorageBackend(settings.MEDIA_BASE_URL)
image_processor: ImageProcessor = NoopImageProcessor()


@router.post("/upload", response_model=UploadResponse, status_code=201)
async def create_upload(payload: UploadRequest, db: AsyncSession = Depends(get_db)):
    """Reserve a media asset and hand back a presigned URL to PUT the bytes."""
    if payload.kind not in _ALLOWED_KINDS:
        raise HTTPException(status_code=422, detail=f"kind invalido: {payload.kind}")

    media_id = str(uuid4())
    ext = (payload.filename or "").rsplit(".", 1)[-1] if payload.filename else "bin"
    storage_key = f"{payload.item_id}/{media_id}.{ext}"
    presigned = storage.presign_put(storage_key, payload.content_type)

    asset = MediaAsset(
        id=media_id,
        item_id=payload.item_id,
        kind=payload.kind,
        status="pending",
        url=presigned.get_url,
        content_type=payload.content_type,
    )
    db.add(asset)
    await db.commit()

    return UploadResponse(
        media_id=media_id,
        upload_url=presigned.upload_url,
        get_url=presigned.get_url,
        status="pending",
    )


@router.post("/{media_id}/confirm", response_model=MediaAssetOut)
async def confirm_upload(
    media_id: str, payload: ConfirmRequest, db: AsyncSession = Depends(get_db)
):
    """Mark an asset uploaded and record content_type/size after the PUT."""
    result = await db.execute(select(MediaAsset).where(MediaAsset.id == media_id))
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Media no encontrada")

    asset.status = "uploaded"
    if payload.content_type is not None:
        asset.content_type = payload.content_type
    if payload.bytes is not None:
        asset.bytes = payload.bytes

    # Hook de procesamiento (no-op por defecto): WebP/AVIF en producción.
    if asset.kind == "image":
        image_processor.process(asset.url)

    await db.commit()
    await db.refresh(asset)
    return asset


@router.get("/items/{item_id}/media", response_model=list[MediaAssetOut])
async def list_item_media(item_id: str, db: AsyncSession = Depends(get_db)):
    """All media assets associated with a given question (item)."""
    result = await db.execute(
        select(MediaAsset)
        .where(MediaAsset.item_id == item_id)
        .order_by(MediaAsset.created_at.asc())
    )
    return list(result.scalars().all())


@router.delete("/{media_id}", status_code=204)
async def delete_media(media_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(MediaAsset).where(MediaAsset.id == media_id))
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Media no encontrada")
    await db.delete(asset)
    await db.commit()
    return None


@router.get("/health")
async def health():
    return {"status": "ok", "service": "media-svc"}
