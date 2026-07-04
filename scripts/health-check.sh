#!/usr/bin/env bash
# health-check.sh — Comprueba /health de los servicios core levantados.
set -uo pipefail
# name|port|health-path
SVCS=(
  "gateway|8000|/health"
  "auth-svc|8001|/health"
  "session-svc|8002|/api/v1/sessions/health"
  "algorithm-svc|8004|/api/v1/algorithm/health"
  "question-bank-svc|8005|/api/v1/questions/health"
  "progress-svc|8007|/api/v1/progress/health"
  "gamification-svc|8009|/api/v1/gamification/health"
  "study-svc|8015|/api/v1/study/health"
  "tutor-svc|8016|/api/v1/tutor/health"
  "anatomy-svc|8023|/api/v1/anatomy/health"
  "ai-gen-svc|8024|/api/v1/ai/health"
)
fail=0
for row in "${SVCS[@]}"; do
  IFS='|' read -r name port path <<< "$row"
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$port$path" 2>/dev/null || echo 000)
  if [ "$code" = "200" ]; then
    printf "  \033[32mOK\033[0m   %-20s :%s%s\n" "$name" "$port" "$path"
  else
    printf "  \033[31mFAIL\033[0m %-20s :%s%s (HTTP %s)\n" "$name" "$port" "$path" "$code"
    fail=1
  fi
done
exit $fail
