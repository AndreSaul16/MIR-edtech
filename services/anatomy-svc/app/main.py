from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.database import async_session, engine
from app.models import Base
from app.routes import router
from app.seed import seed_anatomy_models


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Crea las tablas sin depender de migraciones externas y siembra el catálogo
    # de forma idempotente (solo si la tabla está vacía). El servicio arranca
    # aunque la BD no esté disponible en boot.
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with async_session() as db:
            await seed_anatomy_models(db)
    except Exception:
        pass
    yield


app = FastAPI(title="MIR Anatomy Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/anatomy", tags=["anatomy"])

from app.observability import instrument

instrument(app, "anatomy-svc")
