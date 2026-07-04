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
        pass
    yield


app = FastAPI(title="MIR Social Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/social", tags=["social"])

from app.observability import instrument

instrument(app, "social-svc")
