import os

# The app engine is built when app.database is imported. In test there is no
# PostgreSQL / asyncpg driver, so point DATABASE_URL at SQLite before importing
# app modules. The prod engine is never actually used (get_db is overridden).
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.main import app
from app.models import Base
from app.seed import seed_rag_chunks

# Shared in-memory SQLite (no PostgreSQL / pgvector in test).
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
async def client():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with TestSession() as session:
        await seed_rag_chunks(session)

    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
def seed_chunks():
    """Plain chunk dicts for unit-testing retrieval/graph without a DB."""
    return [
        {
            "id": "c1",
            "source_id": "s1",
            "title": "Criterios diagnósticos de diabetes",
            "content": (
                "El diagnóstico de diabetes mellitus se establece con una glucemia "
                "en ayunas mayor o igual a 126 mg/dl o una HbA1c mayor o igual a 6.5%."
            ),
            "embedding": None,
        },
        {
            "id": "c2",
            "source_id": "s2",
            "title": "Definición de hipertensión arterial",
            "content": (
                "Se define hipertensión arterial como una presión arterial sistólica "
                "mayor o igual a 140 mmHg o diastólica mayor o igual a 90 mmHg."
            ),
            "embedding": None,
        },
        {
            "id": "c3",
            "source_id": "s3",
            "title": "Manejo inicial de la sepsis",
            "content": (
                "En la sepsis se administran antibióticos de amplio espectro en la "
                "primera hora y reanimación con cristaloides a 30 ml/kg."
            ),
            "embedding": None,
        },
    ]
