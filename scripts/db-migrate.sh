#!/usr/bin/env bash
# db-migrate.sh — Runner de migraciones SQL numeradas contra el PostgreSQL podman.
# Aplica en orden los ficheros infra/db/migrations/NNNNNN_*.up.sql y registra
# los aplicados en la tabla schema_migrations. `down` revierte el último.
#
#   scripts/db-migrate.sh up        # aplica pendientes
#   scripts/db-migrate.sh status    # lista aplicadas/pendientes
#   scripts/db-migrate.sh down      # revierte la última aplicada
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGDIR="$ROOT/infra/db/migrations"
PG_CONTAINER="${PG_CONTAINER:-mir-postgres}"
PSQL="podman exec -i $PG_CONTAINER psql -U mir -d mir -v ON_ERROR_STOP=1 -q"

ensure_table() {
  $PSQL -c "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW());" >/dev/null
}

applied() { podman exec -i "$PG_CONTAINER" psql -U mir -d mir -tAq -c "SELECT version FROM schema_migrations ORDER BY version;"; }

cmd="${1:-up}"
ensure_table

case "$cmd" in
  up)
    for up in "$MIGDIR"/*.up.sql; do
      [ -e "$up" ] || continue
      ver="$(basename "$up" | sed -E 's/_.*//')"
      if applied | grep -qx "$ver"; then continue; fi
      echo ">> Aplicando migración $ver ($(basename "$up"))"
      if $PSQL < "$up"; then
        $PSQL -c "INSERT INTO schema_migrations(version) VALUES ('$ver') ON CONFLICT DO NOTHING;" >/dev/null
      else
        echo "!! Falló migración $ver" >&2; exit 1
      fi
    done
    echo ">> Migraciones al día."
    ;;
  down)
    last="$(applied | tail -1)"
    [ -z "$last" ] && { echo "No hay migraciones aplicadas."; exit 0; }
    down="$(ls "$MIGDIR/${last}"_*.down.sql 2>/dev/null | head -1)"
    [ -z "$down" ] && { echo "No existe down para $last" >&2; exit 1; }
    echo ">> Revirtiendo $last ($(basename "$down"))"
    $PSQL < "$down" && $PSQL -c "DELETE FROM schema_migrations WHERE version='$last';" >/dev/null
    ;;
  status)
    echo "Aplicadas:"; applied | sed 's/^/  /'
    echo "En disco:"; for up in "$MIGDIR"/*.up.sql; do [ -e "$up" ] && echo "  $(basename "$up" | sed -E 's/_.*//') $(basename "$up")"; done
    ;;
  *) echo "uso: db-migrate.sh {up|down|status}" >&2; exit 2;;
esac
