"""Fija DATABASE_URL a SQLite en memoria antes de importar la app.
En el entorno de test no hay PostgreSQL/asyncpg; el engine se crea a nivel de módulo
al importar app.database, por lo que la variable debe estar puesta de antemano.
"""
import os

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
