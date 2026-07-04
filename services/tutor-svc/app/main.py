from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import pgvector_store
from app.config import settings
from app.database import async_session, engine
from app.models import Base
from app.routes import router
from app.seed import seed_rag_chunks, sync_pgvector_embeddings


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables without external migrations.
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    # pgvector: crea extensión, tabla e índice cuando el backend es pgvector.
    pgvector_ready = False
    if settings.VECTOR_BACKEND == "pgvector":
        try:
            pgvector_ready = await pgvector_store.ensure_schema(engine, settings.EMBEDDING_DIM)
        except Exception:
            pgvector_ready = False
    app.state.pgvector_ready = pgvector_ready
    pgvector_store.READY = pgvector_ready
    # Seed example clinical guidelines so retrieval works in dev.
    async with async_session() as session:
        await seed_rag_chunks(session)
        if pgvector_ready:
            await sync_pgvector_embeddings(session)
    yield


app = FastAPI(title="MIR Tutor Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/tutor", tags=["tutor"])

from app.observability import instrument

instrument(app, "tutor-svc")
