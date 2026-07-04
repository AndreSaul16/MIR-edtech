"""Image post-processing hook (WebP/AVIF transcoding).

Real deployments transcode uploaded images to WebP/AVIF for delivery. This
module defines the ``ImageProcessor`` contract and a NO-OP fallback so the
service works out of the box; wire a real processor in production.
"""
from __future__ import annotations

from typing import Protocol
from dataclasses import dataclass


@dataclass(frozen=True)
class ProcessResult:
    output_url: str
    format: str  # e.g. "webp", "avif", or "original"
    processed: bool


class ImageProcessor(Protocol):
    def process(self, source_url: str, target_format: str = "webp") -> ProcessResult:
        ...


class NoopImageProcessor:
    """FALLBACK (non-production): returns the source unchanged, no transcode."""

    def process(self, source_url: str, target_format: str = "webp") -> ProcessResult:
        return ProcessResult(output_url=source_url, format="original", processed=False)
