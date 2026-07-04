import os

# El engine de la app se crea al importar app.database. En el entorno de test
# no hay PostgreSQL ni driver asyncpg, así que apuntamos a SQLite. Este engine
# no se usa realmente (el lifespan no corre bajo ASGITransport); las pruebas
# usan test_engine con override de get_db.
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")

import pytest
import pytest_asyncio
from unittest.mock import AsyncMock
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import StaticPool

from app.main import app
from app.database import get_db
from app.models import Base
import app.routes as routes

# Motor SQLite en memoria compartido (no hay PostgreSQL en test).
test_engine = create_async_engine(
    "sqlite+aiosqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSession = async_sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)


async def _override_get_db():
    async with TestSession() as session:
        yield session


@pytest_asyncio.fixture
async def client(monkeypatch):
    # Crea el schema en la BD de test.
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    app.dependency_overrides[get_db] = _override_get_db

    # Redis: publisher como no-op para poder aseverar llamadas sin broker real.
    fake_publish = AsyncMock(return_value=True)
    monkeypatch.setattr(routes.redis_publisher, "publish", fake_publish)
    app.state.fake_publish = fake_publish

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
def mock_algorithm(monkeypatch):
    """Parchea la llamada HTTP a algorithm-svc con una respuesta FSRS/IRT."""

    def _apply(response: dict | None):
        mock = AsyncMock(return_value=response)
        monkeypatch.setattr(routes, "submit_to_algorithm", mock)
        return mock

    return _apply


ALGO_OK = {
    "message": "Respuesta correcta. Rating FSRS-5: 4/4.",
    "rating": 4,
    "stability": 12.5,
    "difficulty": 4.8,
    "retrievability": 0.9,
    "state": "review",
    "next_review": "2026-07-10T12:00:00",
    "mastery_probability": 0.82,
    "mastery_achieved": True,
    "updated_ability": 0.35,
    "recommended_ease": "ready_for_harder",
}
