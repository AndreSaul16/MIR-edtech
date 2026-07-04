"""Seed a handful of clinical-guideline RAG chunks so retrieval works in dev/test.

Idempotent: only inserts when `rag_chunks` is empty. Embeddings are computed with
the currently selected embedding provider so the vector leg is consistent with
queries.
"""

from __future__ import annotations

from typing import List, Sequence, Tuple

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import pgvector_store
from app.embeddings import get_embedding_provider
from app.models import RagChunk, RagSource

_SEED = [
    (
        "Guía ADA — Diabetes Mellitus tipo 2",
        "guideline",
        [
            (
                "Criterios diagnósticos de diabetes",
                "El diagnóstico de diabetes mellitus se establece con una glucemia "
                "plasmática en ayunas mayor o igual a 126 mg/dl, una HbA1c mayor o "
                "igual a 6.5%, o una glucemia a las 2 horas mayor o igual a 200 mg/dl "
                "en la prueba de tolerancia oral a la glucosa.",
            ),
            (
                "Tratamiento inicial de la diabetes tipo 2",
                "La metformina es el fármaco de primera línea en el tratamiento de la "
                "diabetes mellitus tipo 2, junto con cambios en el estilo de vida. La "
                "insulina se reserva para hiperglucemia sintomática grave.",
            ),
        ],
    ),
    (
        "Guía ESC — Hipertensión arterial",
        "guideline",
        [
            (
                "Definición de hipertensión arterial",
                "Se define hipertensión arterial como una presión arterial sistólica "
                "mayor o igual a 140 mmHg o una presión arterial diastólica mayor o "
                "igual a 90 mmHg medida en consulta de forma repetida.",
            ),
        ],
    ),
    (
        "Surviving Sepsis Campaign",
        "society_consensus",
        [
            (
                "Manejo inicial de la sepsis",
                "En la sepsis se recomienda administrar antibióticos de amplio espectro "
                "en la primera hora, junto con reanimación con cristaloides a 30 ml/kg y "
                "medición del lactato sérico para guiar la reanimación.",
            ),
        ],
    ),
    (
        "Guía ESC — Infarto agudo de miocardio",
        "guideline",
        [
            (
                "Diagnóstico del infarto de miocardio",
                "El infarto agudo de miocardio con elevación del ST se diagnostica por "
                "dolor torácico y elevación persistente del segmento ST en el "
                "electrocardiograma; la reperfusión precoz mediante angioplastia primaria "
                "es el tratamiento de elección.",
            ),
        ],
    ),
]


async def seed_rag_chunks(session: AsyncSession) -> int:
    existing = await session.scalar(select(func.count()).select_from(RagChunk))
    if existing:
        return 0

    embedder = get_embedding_provider()
    inserted = 0
    for title, source_type, chunks in _SEED:
        source = RagSource(title=title, source_type=source_type, publisher=title)
        session.add(source)
        await session.flush()  # get source.id
        contents = [c for _, c in chunks]
        vectors = await embedder.embed(contents)
        for idx, ((ctitle, content), vec) in enumerate(zip(chunks, vectors)):
            session.add(
                RagChunk(
                    source_id=source.id,
                    title=ctitle,
                    content=content,
                    chunk_index=idx,
                    embedding=vec,
                )
            )
            inserted += 1
    await session.commit()
    return inserted


async def sync_pgvector_embeddings(session: AsyncSession) -> int:
    """Sincroniza los embeddings de todos los rag_chunks a la tabla pgvector.

    Solo hace algo sobre PostgreSQL con pgvector disponible; devuelve el nº de
    filas upsertadas (0 si no aplica).
    """
    if not pgvector_store.is_postgres(session.bind):
        return 0
    rows = (await session.execute(select(RagChunk))).scalars().all()
    payload: List[Tuple[str, Sequence[float]]] = [
        (c.id, c.embedding) for c in rows if c.embedding
    ]
    return await pgvector_store.upsert_embeddings(session, payload)


async def ingest_document(
    session: AsyncSession,
    title: str,
    source_type: str,
    chunks: Sequence[Tuple[str, str]],
) -> List[str]:
    """Ingesta un documento (fuente + pasajes), calcula embeddings y los indexa.

    Almacena el embedding en la columna JSON (fallback en memoria) y, si hay
    pgvector, también en la tabla vectorial. Devuelve los IDs de chunk creados.
    """
    embedder = get_embedding_provider()
    source = RagSource(title=title, source_type=source_type, publisher=title)
    session.add(source)
    await session.flush()
    contents = [content for _t, content in chunks]
    vectors = await embedder.embed(contents)
    created: List[str] = []
    pg_rows: List[Tuple[str, Sequence[float]]] = []
    for idx, ((ctitle, content), vec) in enumerate(zip(chunks, vectors)):
        chunk = RagChunk(
            source_id=source.id, title=ctitle, content=content,
            chunk_index=idx, embedding=vec,
        )
        session.add(chunk)
        await session.flush()
        created.append(chunk.id)
        pg_rows.append((chunk.id, vec))
    await session.commit()
    if pgvector_store.is_postgres(session.bind):
        await pgvector_store.upsert_embeddings(session, pg_rows)
    return created
