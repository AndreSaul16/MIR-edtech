from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class UploadRequest(BaseModel):
    item_id: str
    kind: str = Field(default="image")  # image | audio | video
    filename: Optional[str] = None
    content_type: Optional[str] = None


class UploadResponse(BaseModel):
    media_id: str
    upload_url: str  # presigned PUT target
    get_url: str
    status: str


class ConfirmRequest(BaseModel):
    content_type: Optional[str] = None
    bytes: Optional[int] = None


class MediaAssetOut(BaseModel):
    id: str
    item_id: str
    kind: str
    status: str
    url: str
    content_type: Optional[str]
    bytes: Optional[int]
    created_at: datetime
    model_config = {"from_attributes": True}
