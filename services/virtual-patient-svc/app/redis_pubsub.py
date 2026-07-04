"""Publicación de presencia/estado en Redis — OPCIONAL.

Si Redis no está disponible el servicio degrada silenciosamente: `connect`
marca el cliente como no disponible y `publish` es un no-op. Nunca lanza al
flujo principal de la consulta.
"""

import json

try:
    import redis.asyncio as aioredis
except Exception:  # noqa: BLE001 - redis siempre está en el venv, pero no rompemos
    aioredis = None  # type: ignore

from app.config import settings


class RedisPresence:
    def __init__(self) -> None:
        self.redis_url = settings.REDIS_URL
        self.client = None
        self.available = False

    async def connect(self) -> None:
        if aioredis is None:
            self.available = False
            return
        try:
            self.client = aioredis.from_url(self.redis_url)
            await self.client.ping()
            self.available = True
        except Exception:  # noqa: BLE001
            self.client = None
            self.available = False

    async def disconnect(self) -> None:
        if self.client is not None:
            try:
                await self.client.close()
            except Exception:  # noqa: BLE001
                pass
        self.client = None
        self.available = False

    async def publish(self, channel: str, message: dict) -> None:
        if not self.available or self.client is None:
            return
        try:
            await self.client.publish(channel, json.dumps(message))
        except Exception:  # noqa: BLE001
            self.available = False


redis_presence = RedisPresence()
