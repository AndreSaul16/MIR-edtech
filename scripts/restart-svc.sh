#!/usr/bin/env bash
# restart-svc.sh <name> <port> [extra-env...] — Reinicia un servicio uvicorn concreto.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOGDIR="/tmp/mir-logs"
name="$1"; port="$2"; shift 2
pkill -f "uvicorn app.main:app --host 0.0.0.0 --port $port" 2>/dev/null || true
sleep 1
( cd "$ROOT/services/$name" && env "$@" \
    "$ROOT/.venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port "$port" \
    > "$LOGDIR/$name.log" 2>&1 & echo $! >> "$LOGDIR/pids" )
sleep 3
echo "reiniciado $name :$port"
