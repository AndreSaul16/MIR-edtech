from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import async_session, engine
from app.models import Base
from app.routes import router
from app.seed import seed_rag_chunks


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables without external migrations.
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    # Seed example clinical guidelines so retrieval works in dev.
    async with async_session() as session:
        await seed_rag_chunks(session)
    yield


app = FastAPI(title="MIR Tutor Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/tutor", tags=["tutor"])

from app.observability import instrument

instrument(app, "tutor-svc")
