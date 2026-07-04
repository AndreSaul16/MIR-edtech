"""Clientes externos de study-svc: algorithm-svc (HTTP) y Redis (pub/sub).

Ambas integraciones degradan con gracia: si el servicio remoto no está
disponible, se registra el error y se devuelve None / no-op en lugar de
propagar la excepción, para no romper el flujo de estudio.
"""

import json
import logging
from typing import Optional

import httpx
import redis.asyncio as aioredis

from app.config import settings

logger = logging.getLogger("study-svc.clients")


async def submit_to_algorithm(payload: dict) -> Optional[dict]:
    """Llama a algorithm-svc POST /api/v1/algorithm/submit.

    Devuelve el dict de respuesta FSRS/IRT o None si el servicio falla.
    """
    url = f"{settings.ALGORITHM_SVC_URL.rstrip('/')}/api/v1/algorithm/submit"
    try:
        async with httpx.AsyncClient(timeout=settings.ALGORITHM_TIMEOUT_SECONDS) as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("algorithm-svc no disponible (%s): %s", url, exc)
        return None


class RedisPublisher:
    """Publicador Redis async con conexión perezosa y degradación grácil."""

    def __init__(self) -> None:
        self._client: Optional[aioredis.Redis] = None

    async def connect(self) -> None:
        try:
            self._client = aioredis.from_url(settings.REDIS_URL)
            await self._client.ping()
            logger.info("Conexión a Redis establecida (%s).", settings.REDIS_URL)
        except Exception as exc:  # noqa: BLE001 - degradar con gracia
            logger.warning("No se pudo conectar a Redis: %s", exc)
            self._client = None

    async def disconnect(self) -> None:
        if self._client is not None:
            try:
                await self._client.close()
            except Exception:  # noqa: BLE001
                pass
            self._client = None

    async def publish(self, channel: str, message: dict) -> bool:
        """Publica un mensaje. Devuelve True si se publicó, False si degradó."""
        if self._client is None:
            logger.debug("Redis no disponible; evento descartado: %s", message)
            return False
        try:
            await self._client.publish(channel, json.dumps(message, default=str))
            return True
        except Exception as exc:  # noqa: BLE001 - degradar con gracia
            logger.warning("Fallo publicando en Redis: %s", exc)
            return False


redis_publisher = RedisPublisher()
