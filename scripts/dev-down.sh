#!/usr/bin/env bash
# dev-down.sh — Para los servicios uvicorn y (opcionalmente) la infra podman.
#   scripts/dev-down.sh          # para servicios + infra
#   scripts/dev-down.sh services # solo servicios uvicorn
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOGDIR="/tmp/mir-logs"

echo ">> Parando servicios uvicorn…"
if [ -f "$LOGDIR/pids" ]; then
  while read -r pid; do [ -n "$pid" ] && kill "$pid" 2>/dev/null || true; done < "$LOGDIR/pids"
  : > "$LOGDIR/pids"
fi
# Backstop: mata cualquier uvicorn app.main:app remanente
pkill -f "uvicorn app.main:app" 2>/dev/null || true

if [ "${1:-all}" != "services" ]; then
  echo ">> Parando infra podman…"
  podman-compose -f "$ROOT/deploy/podman/infra-compose.yml" down
fi
echo ">> Down completo."
