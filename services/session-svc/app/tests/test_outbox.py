"""Tests del Transactional Outbox Pattern (ADR-012) — lógica pura + relay con dobles."""
import json

import pytest

from app.outbox import (
    OUTBOX_COLLECTION,
    PROGRESS_EVENTS_CHANNEL,
    STATUS_PENDING,
    STATUS_PROCESSED,
    OutboxRelay,
    build_event,
    to_redis_payload,
)


def test_build_event_shape():
    ev = build_event("session.answer_recorded", "sess-1", {"user_id": "u1", "points": 10})
    assert ev["event_type"] == "session.answer_recorded"
    assert ev["session_id"] == "sess-1"
    assert ev["status"] == STATUS_PENDING
    assert ev["payload"]["points"] == 10
    assert ev["event_id"]  # uuid presente
    assert ev["processed_at"] is None


def test_build_event_ids_unique():
    a = build_event("t", "s", {})
    b = build_event("t", "s", {})
    assert a["event_id"] != b["event_id"]


def test_to_redis_payload_serializes_core_fields():
    ev = build_event("session.answer_recorded", "sess-9", {"user_id": "u2", "points": 0})
    decoded = json.loads(to_redis_payload(ev))
    assert decoded["event_id"] == ev["event_id"]
    assert decoded["event_type"] == "session.answer_recorded"
    assert decoded["session_id"] == "sess-9"
    assert decoded["payload"]["user_id"] == "u2"
    # No filtra campos internos como status/attempts
    assert "status" not in decoded


# --- Dobles en memoria para el relay ---

class _FakeCursor:
    def __init__(self, docs):
        self._docs = docs

    def sort(self, *_a, **_k):
        return self

    def limit(self, *_a, **_k):
        return self

    def __aiter__(self):
        async def gen():
            for d in list(self._docs):
                yield d
        return gen()


class _FakeCollection:
    def __init__(self):
        self.docs: list[dict] = []

    def find(self, query):
        status = query.get("status")
        return _FakeCursor([d for d in self.docs if d.get("status") == status])

    async def insert_one(self, doc, session=None):
        self.docs.append(doc)

    async def update_one(self, flt, update, session=None):
        for d in self.docs:
            if d["event_id"] == flt.get("event_id"):
                d.update(update.get("$set", {}))
                for k, v in update.get("$inc", {}).items():
                    d[k] = d.get(k, 0) + v


class _FakeDB:
    def __init__(self):
        self._cols: dict[str, _FakeCollection] = {}

    def __getitem__(self, name):
        return self._cols.setdefault(name, _FakeCollection())


class _FakeRedis:
    def __init__(self, fail_first=0):
        self.published: list[tuple[str, dict]] = []
        self._fail = fail_first

    async def publish(self, channel, message):
        if self._fail > 0:
            self._fail -= 1
            raise RuntimeError("redis down")
        self.published.append((channel, message))


@pytest.mark.asyncio
async def test_relay_publishes_and_marks_processed():
    db = _FakeDB()
    redis = _FakeRedis()
    await db[OUTBOX_COLLECTION].insert_one(build_event("t", "s1", {"points": 10}))
    await db[OUTBOX_COLLECTION].insert_one(build_event("t", "s2", {"points": 0}))

    relay = OutboxRelay(lambda: db, redis)
    published = await relay._drain_once()

    assert published == 2
    assert len(redis.published) == 2
    assert all(c == PROGRESS_EVENTS_CHANNEL for c, _ in redis.published)
    assert all(d["status"] == STATUS_PROCESSED for d in db[OUTBOX_COLLECTION].docs)


@pytest.mark.asyncio
async def test_relay_is_idempotent_no_reprocess():
    db = _FakeDB()
    redis = _FakeRedis()
    await db[OUTBOX_COLLECTION].insert_one(build_event("t", "s1", {}))

    relay = OutboxRelay(lambda: db, redis)
    await relay._drain_once()
    # Segunda pasada: nada pendiente → no republica.
    published_again = await relay._drain_once()
    assert published_again == 0
    assert len(redis.published) == 1


@pytest.mark.asyncio
async def test_relay_retries_failed_events():
    db = _FakeDB()
    redis = _FakeRedis(fail_first=1)  # el primer publish falla
    await db[OUTBOX_COLLECTION].insert_one(build_event("t", "s1", {}))

    relay = OutboxRelay(lambda: db, redis)
    first = await relay._drain_once()
    assert first == 0  # falló, sigue pendiente
    assert db[OUTBOX_COLLECTION].docs[0]["status"] == STATUS_PENDING
    assert db[OUTBOX_COLLECTION].docs[0]["attempts"] == 1

    second = await relay._drain_once()  # reintento OK
    assert second == 1
    assert db[OUTBOX_COLLECTION].docs[0]["status"] == STATUS_PROCESSED


@pytest.mark.asyncio
async def test_relay_noop_without_db():
    relay = OutboxRelay(lambda: None, _FakeRedis())
    assert await relay._drain_once() == 0
