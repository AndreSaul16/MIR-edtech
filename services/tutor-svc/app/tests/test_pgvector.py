"""Tests del camino pgvector del retrieval del tutor.

- Unit: el `HybridRetriever` con un `vector_searcher` inyectado usa el ranking
  del store vectorial (sin BD) — valida el cableado de la pierna pgvector.
- Integración (@pytest.mark.integration): round-trip real contra el PostgreSQL
  con pgvector levantado (ensure_schema → upsert → search). Se salta si no hay
  BD alcanzable en localhost:5432.
"""
import os

import pytest

from app import pgvector_store
from app.retrieval import HybridRetriever

PG_DSN = os.getenv(
    "TEST_PG_DSN", "postgresql+asyncpg://mir:mirpass@localhost:5432/mir"
)


# --------------------------------------------------------------------------- #
# Unit: la pierna vectorial inyectada domina el orden vía RRF
# --------------------------------------------------------------------------- #
@pytest.mark.asyncio
async def test_injected_vector_searcher_drives_ranking():
    chunks = [
        {"id": "a", "source_id": "s", "title": "A", "content": "alfa beta"},
        {"id": "b", "source_id": "s", "title": "B", "content": "gamma delta"},
        {"id": "c", "source_id": "s", "title": "C", "content": "epsilon zeta"},
    ]

    async def fake_search(query_vec, k):
        # El store "vectorial" declara c > b > a por similitud.
        return [("c", 0.99), ("b", 0.80), ("a", 0.10)]

    retriever = HybridRetriever(rrf_k=60, vector_searcher=fake_search)
    # Query sin solape léxico → BM25 vacío, manda la pierna vectorial.
    results = await retriever.retrieve("consulta sin overlap", chunks, top_k=3)
    assert [r.chunk_id for r in results][0] == "c"
    assert {r.chunk_id for r in results} == {"a", "b", "c"}


@pytest.mark.asyncio
async def test_vector_searcher_ids_not_in_corpus_are_ignored():
    chunks = [{"id": "a", "source_id": "s", "title": "A", "content": "alfa"}]

    async def fake_search(query_vec, k):
        return [("zzz", 0.9), ("a", 0.5)]  # 'zzz' no está en el corpus local

    retriever = HybridRetriever(rrf_k=60, vector_searcher=fake_search)
    results = await retriever.retrieve("alfa", chunks, top_k=5)
    assert [r.chunk_id for r in results] == ["a"]


# --------------------------------------------------------------------------- #
# Serialización a literal pgvector
# --------------------------------------------------------------------------- #
def test_pgvector_literal_format():
    lit = pgvector_store._to_pgvector_literal([0.1, -0.2, 1.0])
    assert lit.startswith("[") and lit.endswith("]")
    assert lit == "[0.10000000,-0.20000000,1.00000000]"


# --------------------------------------------------------------------------- #
# Integración con PostgreSQL + pgvector reales
# --------------------------------------------------------------------------- #
async def _pg_available(engine) -> bool:
    try:
        async with engine.begin() as conn:
            await conn.exec_driver_sql("SELECT 1")
        return True
    except Exception:
        return False


@pytest.mark.integration
@pytest.mark.asyncio
async def test_pgvector_roundtrip_live():
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    engine = create_async_engine(PG_DSN)
    if not await _pg_available(engine):
        pytest.skip("PostgreSQL no disponible en localhost:5432")

    dim = 8
    ready = await pgvector_store.ensure_schema(engine, dim)
    assert ready is True

    Session = async_sessionmaker(engine, expire_on_commit=False)
    async with Session() as session:
        # Dos vectores ortogonales; la consulta se parece más al primero.
        await pgvector_store.upsert_embeddings(
            session,
            [
                ("live-x", [1, 0, 0, 0, 0, 0, 0, 0]),
                ("live-y", [0, 1, 0, 0, 0, 0, 0, 0]),
            ],
        )
        hits = await pgvector_store.search(session, [0.9, 0.1, 0, 0, 0, 0, 0, 0], top_k=2)
        assert hits[0][0] == "live-x"
        assert hits[0][1] > hits[1][1]  # mayor similitud coseno
        # Limpieza: elimina la tabla de dim=8 para no dejar deriva de dimensión
        # frente al servicio real (que la recrea a EMBEDDING_DIM al arrancar).
        from sqlalchemy import text
        await session.execute(text("DROP TABLE IF EXISTS rag_embeddings CASCADE"))
        await session.commit()
    await engine.dispose()
