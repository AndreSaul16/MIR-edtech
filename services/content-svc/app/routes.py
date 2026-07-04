import os
import aiofiles
from pathlib import Path
from uuid import uuid4
from datetime import datetime

from fastapi import APIRouter, UploadFile, File, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse
from app.config import settings

router = APIRouter()
UPLOAD_DIR = Path(settings.UPLOAD_DIR)


def _ensure_upload_dir(folder: str) -> Path:
    """Crea el directorio de subida de forma perezosa (no en import, para no
    fallar con PermissionError donde /data no existe o no es escribible)."""
    dest_dir = UPLOAD_DIR / folder
    dest_dir.mkdir(parents=True, exist_ok=True)
    return dest_dir

@router.post("/upload")
async def upload_content(file: UploadFile = File(...), folder: str = "general"):
    if file.content_type not in settings.ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail=f"Tipo {file.content_type} no permitido")

    ext = Path(file.filename).suffix if file.filename else ".bin"
    asset_id = str(uuid4())
    dest_dir = _ensure_upload_dir(folder)
    dest_path = dest_dir / f"{asset_id}{ext}"
    
    async with aiofiles.open(dest_path, "wb") as f:
        while chunk := await file.read(1024 * 1024):
            await f.write(chunk)
    
    return {
        "asset_id": asset_id,
        "filename": file.filename,
        "content_type": file.content_type,
        "path": str(dest_path.relative_to(UPLOAD_DIR)),
        "cdn_url": f"{settings.CDN_BASE_URL}/{folder}/{asset_id}{ext}",
        "uploaded_at": datetime.utcnow().isoformat(),
    }

@router.get("/serve/{folder}/{filename}")
async def serve_content(folder: str, filename: str):
    file_path = UPLOAD_DIR / folder / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    return FileResponse(file_path)

@router.get("/health")
async def health():
    return {"status": "ok", "service": "content-svc", "storage_backend": settings.STORAGE_BACKEND}
