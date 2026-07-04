#!/usr/bin/env bash
# dev-up.sh — Levanta infra (podman) + microservicios core (uvicorn desde .venv)
# para validación viva local. NO containeriza los servicios: los corre en el host
# contra la infra en contenedores, con env apuntando a localhost.
#
# Uso:
#   scripts/dev-up.sh            # infra + servicios core
#   scripts/dev-up.sh infra      # solo infra
#
# Logs por servicio en /tmp/mir-logs/<svc>.log ; PIDs en /tmp/mir-logs/pids.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
LOGDIR="/tmp/mir-logs"
mkdir -p "$LOGDIR"
PIDFILE="$LOGDIR/pids"
: > "$PIDFILE"

COMPOSE="deploy/podman/infra-compose.yml"

# --- Env común hacia localhost (host → contenedores con puertos publicados) ---
export PG_DSN_SA="postgresql+asyncpg://mir:mirpass@localhost:5432/mir"   # SQLAlchemy async
export PG_DSN_NATIVE="postgresql://mir:mirpass@localhost:5432/mir"        # asyncpg nativo
export REDIS_BASE="redis://localhost:6379"
export MONGODB_URL="mongodb://localhost:27017"

infra_up() {
  echo ">> Levantando infra (podman-compose)…"
  podman-compose -f "$COMPOSE" up -d
  echo ">> Esperando PostgreSQL…"
  for i in $(seq 1 60); do podman exec mir-postgres pg_isready -U mir -d mir >/dev/null 2>&1 && break; sleep 1; done
  echo ">> Esperando MongoDB…"
  for i in $(seq 1 60); do podman exec mir-mongodb mongosh --quiet --eval "db.adminCommand('ping').ok" >/dev/null 2>&1 && break; sleep 1; done
  echo ">> Init replica set rs0 (idempotente)…"
  podman exec mir-mongodb mongosh --quiet --eval \
    'try { rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]}) } catch(e){}' >/dev/null 2>&1
  echo ">> Extensiones PostgreSQL (vector, timescaledb, uuid-ossp, citext)…"
  podman exec mir-postgres psql -U mir -d mir -q -c \
    'CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE; CREATE EXTENSION IF NOT EXISTS "uuid-ossp"; CREATE EXTENSION IF NOT EXISTS citext;' >/dev/null 2>&1
  echo ">> Aplicando migraciones SQL numeradas…"
  scripts/db-migrate.sh up
}

# start <name> <port> <extra-env...>
start_svc() {
  local name="$1"; local port="$2"; shift 2
  echo ">> uvicorn $name :$port"
  ( cd "services/$name" && env "$@" \
      "$ROOT/.venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port "$port" \
      > "$LOGDIR/$name.log" 2>&1 & echo $! >> "$PIDFILE" )
}

services_up() {
  start_svc auth-svc 8001 DATABASE_URL="$PG_DSN_NATIVE"
  start_svc question-bank-svc 8005 DATABASE_URL="$PG_DSN_SA"
  start_svc algorithm-svc 8004 DATABASE_URL="$PG_DSN_SA" REDIS_URL="$REDIS_BASE/1"
  start_svc progress-svc 8007 DATABASE_URL="$PG_DSN_SA" REDIS_URL="$REDIS_BASE/2"
  start_svc gamification-svc 8009 DATABASE_URL="$PG_DSN_SA" REDIS_URL="$REDIS_BASE/5"
  start_svc session-svc 8002 MONGODB_URL="$MONGODB_URL" REDIS_URL="$REDIS_BASE/0"
  start_svc study-svc 8015 DATABASE_URL="$PG_DSN_SA" REDIS_URL="$REDIS_BASE/5" ALGORITHM_SVC_URL="http://localhost:8004"
  start_svc tutor-svc 8016 DATABASE_URL="$PG_DSN_SA" REDIS_URL="$REDIS_BASE/6" \
    EMBEDDINGS_BACKEND="${EMBEDDINGS_BACKEND:-hash}" VECTOR_BACKEND="${VECTOR_BACKEND:-pgvector}"
  start_svc anatomy-svc 8023 DATABASE_URL="$PG_DSN_SA"
  start_svc ai-gen-svc 8024 DATABASE_URL="$PG_DSN_SA"
  # Gateway al final: rutea a los servicios por localhost
  start_svc gateway 8000 \
    AUTH_SVC_URL="http://localhost:8001" \
    SESSION_SVC_URL="http://localhost:8002" \
    ALGORITHM_SVC_URL="http://localhost:8004" \
    QUESTION_SVC_URL="http://localhost:8005" \
    PROGRESS_SVC_URL="http://localhost:8007" \
    GAMIFICATION_SVC_URL="http://localhost:8009" \
    STUDY_SVC_URL="http://localhost:8015" \
    TUTOR_SVC_URL="http://localhost:8016" \
    ANATOMY_SVC_URL="http://localhost:8023" \
    AI_GEN_SVC_URL="http://localhost:8024"
}

infra_up
if [ "${1:-all}" != "infra" ]; then
  services_up
  echo ">> Esperando arranque de servicios (health)…"
  sleep 6
  scripts/health-check.sh || true
fi
echo ">> Listo. Logs en $LOGDIR"
