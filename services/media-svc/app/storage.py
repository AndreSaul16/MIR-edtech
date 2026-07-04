"""Storage abstraction for direct-to-storage uploads via presigned URLs.

Production would plug in an S3/GCS backend; this module ships a deterministic
``LocalStorageBackend`` fallback so the service (and its tests) run without any
cloud dependency. The fallback returns fake, stable local URLs.
"""
from __future__ import annotations

from typing import Protocol
from dataclasses import dataclass


@dataclass(frozen=True)
class PresignedUpload:
    upload_url: str  # where the client PUTs the bytes
    storage_key: str  # opaque object key
    get_url: str  # where the object is later readable


class StorageBackend(Protocol):
    """Contract every storage backend must satisfy."""

    def presign_put(self, storage_key: str, content_type: str | None = None) -> PresignedUpload:
        ...

    def presign_get(self, storage_key: str) -> str:
        ...


class LocalStorageBackend:
    """FALLBACK (non-production): deterministic fake presigned URLs.

    Produces stable, local URLs derived only from the storage key so tests are
    reproducible. Does NOT move or store any real bytes.
    """

    def __init__(self, base_url: str) -> None:
        self._base_url = base_url.rstrip("/")

    def presign_put(self, storage_key: str, content_type: str | None = None) -> PresignedUpload:
        return PresignedUpload(
            upload_url=f"{self._base_url}/{storage_key}?op=put&fake=1",
            storage_key=storage_key,
            get_url=f"{self._base_url}/{storage_key}",
        )

    def presign_get(self, storage_key: str) -> str:
        return f"{self._base_url}/{storage_key}"
