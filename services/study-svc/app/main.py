from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.database import engine
from app.models import Base
from app.routes import router
from app.clients import redis_publisher


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Crea las tablas sin depender de migraciones externas.
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await redis_publisher.connect()
    yield
    await redis_publisher.disconnect()


app = FastAPI(title="MIR Study Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/study", tags=["study"])

from app.observability import instrument

instrument(app, "study-svc")
