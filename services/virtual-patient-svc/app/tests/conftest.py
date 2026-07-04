import os

# El servicio por defecto apunta a Postgres; para tests forzamos SQLite en
# memoria ANTES de importar la app, y sustituimos el engine por uno con
# StaticPool (única conexión compartida -> las tablas persisten entre sesiones).
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite://")

import pytest  # noqa: E402
from sqlalchemy.ext.asyncio import (  # noqa: E402
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool  # noqa: E402

import app.database as database  # noqa: E402

_test_engine = create_async_engine(
    "sqlite+aiosqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
_test_session = async_sessionmaker(
    _test_engine, class_=AsyncSession, expire_on_commit=False
)

# Parcheamos el módulo database ANTES de que main.py capture engine/async_session.
database.engine = _test_engine
database.async_session = _test_session

from fastapi.testclient import TestClient  # noqa: E402

from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402


async def _override_get_db():
    async with _test_session() as session:
        yield session


app.dependency_overrides[get_db] = _override_get_db


@pytest.fixture()
def client():
    # El context manager dispara el lifespan (create_all + seed sobre SQLite).
    with TestClient(app) as c:
        yield c
