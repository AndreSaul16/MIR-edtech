"""
Transactional Outbox Pattern (ADR-012).

Cuando una sesión colaborativa produce un resultado con impacto en el progreso del
estudiante (p.ej. una respuesta correcta), el session-svc escribe EN LA MISMA
transacción de MongoDB (1) el cambio de estado de la sala y (2) un evento en la
colección `outbox`. Un relay (OutboxRelay) lee los eventos pendientes y los empuja
a Redis para que gamification-svc / dkt-svc actualicen PostgreSQL de forma
idempotente (dedupe por `event_id`).

El diseño separa la lógica pura (serialización + payload) del acceso a Mongo/Redis,
de modo que es testeable sin infraestructura.
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime
from typing import Any, Optional
from uuid import uuid4

logger = logging.getLogger("session-svc.outbox")

OUTBOX_COLLECTION = "outbox"
# Canal Redis del que consumen los servicios de progreso (idempotentes).
PROGRESS_EVENTS_CHANNEL = "progress_events"

# Estados de un evento del outbox.
STATUS_PENDING = "pending"
STATUS_PROCESSED = "processed"


def build_event(event_type: str, session_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Construye un documento de outbox listo para insertar. Lógica pura y testeable."""
    return {
        "event_id": str(uuid4()),
        "event_type": event_type,
        "session_id": session_id,
        "payload": payload,
        "status": STATUS_PENDING,
        "created_at": datetime.utcnow().isoformat(),
        "processed_at": None,
        "attempts": 0,
    }


def to_redis_payload(event: dict[str, Any]) -> str:
    """Serializa un evento de outbox al mensaje que se publica en Redis. Pura y testeable."""
    return json.dumps(
        {
            "event_id": event["event_id"],
            "event_type": event["event_type"],
            "session_id": event["session_id"],
            "payload": event["payload"],
        }
    )


async def enqueue_event(
    db: Any,
    event_type: str,
    session_id: str,
    payload: dict[str, Any],
    *,
    session: Any = None,
) -> dict[str, Any]:
    """
    Inserta un evento en el outbox. Si se pasa una `session` de Mongo, participa en la
    transacción del llamante (misma atomicidad que el cambio de estado de la sala).
    """
    event = build_event(event_type, session_id, payload)
    await db[OUTBOX_COLLECTION].insert_one(event, session=session)
    return event


class OutboxRelay:
    """
    Worker de relay: lee eventos pendientes del outbox, los publica en Redis y los
    marca como procesados. Idempotente por `event_id`; reintenta los no procesados.
    """

    def __init__(self, db_getter, redis_pubsub, poll_interval: float = 2.0, batch_size: int = 100):
        self._db_getter = db_getter
        self._redis = redis_pubsub
        self._poll_interval = poll_interval
        self._batch_size = batch_size
        self._task: Optional[asyncio.Task] = None
        self._running = False

    async def _drain_once(self) -> int:
        """Procesa un lote de eventos pendientes. Devuelve cuántos publicó."""
        db = self._db_getter()
        if db is None:
            return 0
        published = 0
        cursor = (
            db[OUTBOX_COLLECTION]
            .find({"status": STATUS_PENDING})
            .sort("created_at", 1)
            .limit(self._batch_size)
        )
        async for event in cursor:
            try:
                await self._redis.publish(PROGRESS_EVENTS_CHANNEL, json.loads(to_redis_payload(event)))
                await db[OUTBOX_COLLECTION].update_one(
                    {"event_id": event["event_id"]},
                    {
                        "$set": {"status": STATUS_PROCESSED, "processed_at": datetime.utcnow().isoformat()},
                        "$inc": {"attempts": 1},
                    },
                )
                published += 1
            except Exception as exc:  # noqa: BLE001 - reintento en el siguiente ciclo
                logger.warning("outbox relay: fallo publicando %s: %s", event.get("event_id"), exc)
                await db[OUTBOX_COLLECTION].update_one(
                    {"event_id": event["event_id"]}, {"$inc": {"attempts": 1}}
                )
        return published

    async def _loop(self) -> None:
        while self._running:
            try:
                await self._drain_once()
            except Exception as exc:  # noqa: BLE001
                logger.warning("outbox relay loop error: %s", exc)
            await asyncio.sleep(self._poll_interval)

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):  # noqa: BLE001
                pass
            self._task = None
