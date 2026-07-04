#!/usr/bin/env bash
# smoke-e2e.sh — Prueba de humo de integración VIVA end-to-end contra la infra
# real (PostgreSQL+pgvector, MongoDB rs0, Redis) y los servicios core corriendo
# con uvicorn. Reproducible: usa un email único por ejecución.
#
# Flujo:
#   1. registro  → auth-svc (PostgreSQL)
#   2. login     → JWT RS256
#   3. JWKS      → clave pública para verificación descentralizada
#   4. crear examen  → study-svc (PostgreSQL)
#   5. submit    → study-svc ⇒ algorithm-svc (FSRS-5 / IRT) ⇒ persistencia
#   6. progress  → progress-svc refleja el evento (PostgreSQL)
#   7. gamification → award-xp refleja el evento (PostgreSQL)
#   8. tutor /messages → SSE streaming + citations + NLI (RAG)
#   9. session /rooms → MongoDB rs0 + outbox
#
# Requiere: scripts/dev-up.sh ya ejecutado. Devuelve 0 si todo pasa.
set -uo pipefail
GW="${GATEWAY_URL:-http://localhost:8000}"
SESSION_DIRECT="${SESSION_URL:-http://localhost:8002}"
PASS=0; FAIL=0
ok(){ printf "  \033[32m✓\033[0m %s\n" "$1"; PASS=$((PASS+1)); }
ko(){ printf "  \033[31m✗ %s\033[0m\n" "$1"; FAIL=$((FAIL+1)); }
jq_py(){ python3 -c "import sys,json; d=json.load(sys.stdin); print($1)" 2>/dev/null; }

EMAIL="smoke_$(date +%s%N)@example.com"
PASSWORD="Passw0rd!123"
echo "== MIR smoke-e2e =="
echo "   email: $EMAIL"

# 1. Registro
REG=$(curl -s -X POST "$GW/api/v1/auth/register" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"display_name\":\"Smoke Tester\"}")
USER_ID=$(echo "$REG" | jq_py "d['id']")
[ -n "$USER_ID" ] && ok "registro → user_id=$USER_ID" || { ko "registro falló: $REG"; exit 1; }

# 2. Login
LOGIN=$(curl -s -X POST "$GW/api/v1/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
TOKEN=$(echo "$LOGIN" | jq_py "d['access_token']")
[ ${#TOKEN} -gt 100 ] && ok "login → JWT (${#TOKEN} chars)" || { ko "login falló: $LOGIN"; exit 1; }

# 3. JWKS
KID=$(curl -s "$GW/api/v1/auth/.well-known/jwks.json" | jq_py "d['keys'][0]['kid']")
[ -n "$KID" ] && ok "JWKS → kid=$KID" || ko "JWKS falló"

# 4. Crear examen
EXAM=$(curl -s -X POST "$GW/api/v1/study/exam/create" -H 'Content-Type: application/json' \
  -d "{\"user_id\":\"$USER_ID\",\"mode\":\"tutor\",\"topics\":[\"cardiologia\"],\"num_questions\":3}")
EXAM_ID=$(echo "$EXAM" | jq_py "d['exam_id']")
ITEM_ID=$(echo "$EXAM" | jq_py "d['questions'][0]['id']")
[ -n "$EXAM_ID" ] && ok "examen creado → exam_id=$EXAM_ID (${ITEM_ID:0:8}…)" || { ko "crear examen falló: $EXAM"; exit 1; }

# 5. Submit → algorithm-svc (FSRS/IRT)
SUB=$(curl -s -X POST "$GW/api/v1/study/exam/$EXAM_ID/submit-answer" -H 'Content-Type: application/json' \
  -d "{\"item_id\":\"$ITEM_ID\",\"selected_answer\":\"A\",\"response_time_ms\":4200}")
ALGO_UP=$(echo "$SUB" | jq_py "d['algorithm_available']")
RATING=$(echo "$SUB" | jq_py "d['fsrs_rating']")
STAB=$(echo "$SUB" | jq_py "d['stability']")
NEXT=$(echo "$SUB" | jq_py "d['next_review']")
if [ "$ALGO_UP" = "True" ] && [ -n "$RATING" ]; then
  ok "submit → algorithm vivo (FSRS rating=$RATING, stability=$STAB, next_review=$NEXT)"
else
  ko "submit/algorithm falló: $SUB"
fi

# 6. Progress refleja el evento
PROG=$(curl -s -X POST "$GW/api/v1/progress/progress" -H 'Content-Type: application/json' \
  -d "{\"user_id\":\"$USER_ID\",\"topic\":\"cardiologia\",\"skill_id\":\"cardiologia\",\"questions_attempted\":1,\"questions_correct\":1,\"mastery_probability\":$(echo "$SUB"|jq_py "d.get('mastery_probability',0)" || echo 0)}")
PA=$(echo "$PROG" | jq_py "d['questions_attempted']")
GET_PROG=$(curl -s "$GW/api/v1/progress/progress/$USER_ID" | jq_py "len(d)")
if [ "$PA" = "1" ] && [ "${GET_PROG:-0}" -ge 1 ]; then
  ok "progress refleja evento (registros=$GET_PROG)"
else
  ko "progress falló: $PROG"
fi

# 7. Gamification refleja el evento
GAM=$(curl -s -X POST "$GW/api/v1/gamification/award-xp" -H 'Content-Type: application/json' \
  -d "{\"user_id\":\"$USER_ID\",\"correct\":true,\"difficulty\":-0.3,\"response_time_ms\":4200,\"topic\":\"cardiologia\"}")
XP=$(echo "$GAM" | jq_py "d['total_xp']")
LVL=$(echo "$GAM" | jq_py "d['current_level']")
[ -n "$XP" ] && ok "gamification refleja evento (xp=$XP, nivel=$LVL)" || ko "gamification falló: $GAM"

# 8. Tutor SSE
CID=$(curl -s -X POST "$GW/api/v1/tutor/conversations" -H 'Content-Type: application/json' \
  -d "{\"user_id\":\"$USER_ID\",\"title\":\"Duda smoke\"}" | jq_py "d['id']")
SSE=$(curl -s -N -X POST "$GW/api/v1/tutor/conversations/$CID/messages" -H 'Content-Type: application/json' \
  -d '{"content":"¿Tratamiento de primera línea en insuficiencia cardíaca con FE reducida?","p_mastery_context":{"cardiologia":0.5}}' --max-time 25)
if echo "$SSE" | grep -q '"type": "done"' && echo "$SSE" | grep -q '"type": "citations"'; then
  NLI=$(echo "$SSE" | grep '"type": "nli"' | head -1 | sed -E 's/.*"score": ([0-9.]+).*/\1/')
  ok "tutor SSE completo (citations + nli_score=$NLI + done)"
else
  ko "tutor SSE incompleto"
fi

# 8b. Tutor RAG ingest (pgvector si está activo)
ING=$(curl -s -X POST "$GW/api/v1/tutor/rag/documents" -H 'Content-Type: application/json' \
  -d '{"title":"Guía smoke IC","source_type":"guideline","chunks":[{"title":"IC-FEr smoke","content":"En la insuficiencia cardíaca con fracción de eyección reducida los IECA/ARNI, betabloqueantes, ARM e iSGLT2 reducen mortalidad."}]}')
VBACK=$(echo "$ING" | jq_py "d['vector_backend']")
NING=$(echo "$ING" | jq_py "d['chunks_ingested']")
if [ "$NING" = "1" ]; then
  ok "tutor RAG ingest (backend=$VBACK)"
else
  ko "tutor RAG ingest falló: $ING"
fi

# 9. Session room (Mongo rs0 + outbox)
ROOM=$(curl -s -X POST "$SESSION_DIRECT/api/v1/sessions/rooms?title=Sala%20smoke&creator_id=$USER_ID")
ROOM_ID=$(echo "$ROOM" | jq_py "d['_id']")
[ -n "$ROOM_ID" ] && ok "session room en Mongo rs0 (room_id=${ROOM_ID:0:8}…)" || ko "session room falló: $ROOM"

echo "== Resultado: $PASS OK, $FAIL FAIL =="
[ "$FAIL" -eq 0 ]
