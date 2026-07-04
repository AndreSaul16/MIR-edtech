from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.routes import router
from app.database import engine
from app.models import Base


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception:
        # El servicio sigue arrancando aunque la BD no esté disponible al boot;
        # las tablas se crean cuando la BD sea alcanzable (patrón hermano gamification).
        pass
    yield


app = FastAPI(title="MIR Progress Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/progress", tags=["progress"])

from app.observability import instrument

instrument(app, "progress-svc")
