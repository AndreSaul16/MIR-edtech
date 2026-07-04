"""Vector store real sobre pgvector (PostgreSQL).

Tabla `rag_embeddings(chunk_id → rag_chunks.id, embedding vector(dim))` y
búsqueda por similitud coseno con el operador `<=>` de pgvector.

Se usa SQL parametrizado con literales `::vector` (formato '[a,b,c]'), lo que
evita registrar el codec de asyncpg y funciona con el engine async de SQLAlchemy.
Solo opera contra PostgreSQL; en SQLite (tests) el store se considera no
disponible y el retrieval cae al camino coseno en memoria.
"""

from __future__ import annotations

from typing import List, Sequence, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

# Flag global: True cuando la extensión pgvector y la tabla están listas sobre
# PostgreSQL (lo fija el lifespan del servicio). El retrieval lo consulta para
# decidir si usa la pierna vectorial real o el coseno en memoria.
READY: bool = False


def _to_pgvector_literal(vec: Sequence[float]) -> str:
    """Serializa un vector a literal pgvector: '[0.1,0.2,...]'."""
    return "[" + ",".join(f"{float(x):.8f}" for x in vec) + "]"


def is_postgres(bind) -> bool:
    try:
        return bind.dialect.name == "postgresql"
    except AttributeError:  # pragma: no cover
        return False


async def ensure_schema(engine: AsyncEngine, dim: int) -> bool:
    """Crea la extensión, la tabla de embeddings y el índice. Idempotente.

    Devuelve True si pgvector quedó disponible sobre PostgreSQL, False si el
    engine no es PostgreSQL o la extensión no pudo crearse.
    """
    if not is_postgres(engine):
        return False
    async with engine.begin() as conn:
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.execute(
            text(
                f"""
                CREATE TABLE IF NOT EXISTS rag_embeddings (
                    chunk_id  TEXT PRIMARY KEY,
                    embedding vector({dim}) NOT NULL
                )
                """
            )
        )
        # Índice HNSW para coseno: correcto incluso con pocos vectores (a
        # diferencia de IVFFlat, que con lists>>filas puede no devolver vecinos)
        # y sin fase de entrenamiento. pgvector >=0.5 lo soporta.
        await conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS rag_embeddings_cos_idx "
                "ON rag_embeddings USING hnsw (embedding vector_cosine_ops)"
            )
        )
    return True


async def upsert_embeddings(
    session: AsyncSession, rows: Sequence[Tuple[str, Sequence[float]]]
) -> int:
    """Inserta/actualiza embeddings. `rows` = [(chunk_id, vector), ...]."""
    if not rows:
        return 0
    stmt = text(
        "INSERT INTO rag_embeddings (chunk_id, embedding) "
        "VALUES (:cid, (:emb)::vector) "
        "ON CONFLICT (chunk_id) DO UPDATE SET embedding = EXCLUDED.embedding"
    )
    for chunk_id, vec in rows:
        await session.execute(stmt, {"cid": chunk_id, "emb": _to_pgvector_literal(vec)})
    await session.commit()
    return len(rows)


async def search(
    session: AsyncSession, query_vec: Sequence[float], top_k: int = 10
) -> List[Tuple[str, float]]:
    """Top-K por similitud coseno. Devuelve [(chunk_id, similitud), ...] desc."""
    stmt = text(
        "SELECT chunk_id, 1 - (embedding <=> (:q)::vector) AS similarity "
        "FROM rag_embeddings "
        "ORDER BY embedding <=> (:q)::vector "
        "LIMIT :k"
    )
    result = await session.execute(
        stmt, {"q": _to_pgvector_literal(query_vec), "k": top_k}
    )
    return [(row[0], float(row[1])) for row in result.all()]


async def count(session: AsyncSession) -> int:
    try:
        return int(await session.scalar(text("SELECT COUNT(*) FROM rag_embeddings")) or 0)
    except Exception:  # pragma: no cover - tabla ausente en SQLite
        return 0
