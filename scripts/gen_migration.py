#!/usr/bin/env python3
"""Genera DDL CREATE TABLE (dialecto PostgreSQL) desde la metadata SQLAlchemy de
un servicio. Se invoca UNA VEZ POR SERVICIO (con cwd=services/<svc>) para evitar
colisiones del módulo `app.models`. Imprime el DDL por stdout.

Uso: (cd services/<svc> && python /ruta/gen_migration.py <svc-name>)
"""
import sys

from sqlalchemy.schema import CreateTable
from sqlalchemy.dialects import postgresql

# Tablas ya definidas por la migración base 000001 (no re-crear aquí).
BASE_TABLES = {
    "cards", "fatigue_signals", "item_calibration_history", "items",
    "knowledge_states", "medical_contributors", "responses", "review_logs",
    "simulacros", "specialties", "users",
}


def main(svc_name: str) -> None:
    from app.models import Base  # noqa: E402  (import tras fijar cwd)

    ddls = []
    for table in Base.metadata.sorted_tables:
        if table.name in BASE_TABLES:
            print(f"-- [SKIP] {svc_name}.{table.name} colisiona con tabla base 000001",
                  file=sys.stderr)
            continue
        ddl = str(CreateTable(table, if_not_exists=True).compile(dialect=postgresql.dialect()))
        ddl = ddl.strip().rstrip(";") + ";"
        ddls.append(ddl)

    if ddls:
        print(f"-- ===== {svc_name} =====")
        print("\n".join(ddls))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "?")
