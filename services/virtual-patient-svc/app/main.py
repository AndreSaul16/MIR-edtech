from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import async_session, engine
from app.models import Base
from app.redis_pubsub import redis_presence
from app.routes import router
from app.seed import seed_cases


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with async_session() as db:
        await seed_cases(db)
    await redis_presence.connect()
    yield
    await redis_presence.disconnect()


app = FastAPI(title="MIR Virtual Patient Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/virtual-patient", tags=["virtual-patient"])

from app.observability import instrument

instrument(app, "virtual-patient-svc")
