from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import engine
from app.models import Base
from app.routes import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception:
        # El servicio arranca aunque la BD no esté disponible al boot.
        pass
    yield


app = FastAPI(title="MIR AI Generation Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/ai", tags=["ai-generation"])

from app.observability import instrument

instrument(app, "ai-gen-svc")
