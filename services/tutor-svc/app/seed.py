"""Seed a handful of clinical-guideline RAG chunks so retrieval works in dev/test.

Idempotent: only inserts when `rag_chunks` is empty. Embeddings are computed with
the currently selected embedding provider so the vector leg is consistent with
queries.
"""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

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
