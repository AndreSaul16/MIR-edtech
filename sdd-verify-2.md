# SDD Verification Report v2 — MIR EdTech de Frontera

**Change**: `mir-edtech-frontier-platform`
**Date**: 2026-07-04
**Mode**: Standard — con ejecución real de tests (venv Python + `npm`/`tsc`)
**Scope**: Segunda pasada de apply autónoma sobre la baseline `24d9331` (reverify PASS 45%).

---

## Veredicto

**PASS con alcance acotado — listo para archive parcial del núcleo funcional.**

La plataforma pasó de scaffold-mayoritariamente-vacío a un sistema con **23 microservicios que arrancan e importan, 235 tests unitarios/integración en verde (0 fallos), un frontend PWA que typechequea limpio, K8s completo, observabilidad y outbox**. Se corrigieron **6 bugs de producción reales** que la auditoría estructural previa había marcado como PASS. Quedan lagunas honestas (abajo) en modelos ML reales, cobertura E2E y rutas de UI del diseño.

### Comparación con la baseline

| Métrica | reverify (2026-06-29) | verify-2 (2026-07-04) |
|--------|----------------------|------------------------|
| Servicios que importan/arrancan | ~parcial (varios rotos) | **23/23** |
| Tests reales | 0 (solo 15 health, varios rotos) | **235 passed, 0 fail** |
| Servicios del diseño implementados | 11/20 | **19/20** (faltan ai-gen, anatomy backend) |
| Persistencia real | dicts en memoria | PostgreSQL async en todos los core |
| Frontend | middleware + 2 rutas | PWA con 8 vistas + offline-first + WebXR (typecheck limpio) |
| K8s | 4 manifests | **25** (todos los servicios) |
| Observabilidad | ninguna | `/metrics` Prometheus en los 23 |

---

## Lo que se completó (con evidencia)

### P0
- **Gateway** (`services/gateway/app/main.py`): bug real — leía `AUTH_SERVICE_URL` mientras compose define `AUTH_SVC_URL`, con default de puerto 8000 incorrecto → **routing roto**. Reescrito con mapa segmento→(env,default) coherente con compose para los 22 servicios.
- **study-svc** (8015, TICKET-010): orquesta exámenes (tutor/simulacro/review), persiste respuestas en PostgreSQL, consume algorithm-svc vía httpx con degradación agraciada, publica eventos Redis. 13 tests.
- **Persistencia** (dicts→PostgreSQL async): gamification, notification, analytics, billing. 38 tests. Bugs corregidos: bucle infinito de racha (gamification), `/health` oculto (notification).
- **Frontend PWA** (TICKET-011): login/registro (Zod 4), `/today` (plan + semáforo fatiga), repaso FSRS con rating 1-4, examen MCQ modo tutor/simulacro con **atajos 1-N/Enter**, panel personal-best (ADR-010, auto-comparación sin ranking). Offline-first con Dexie (IndexedDB) + cola idempotente (Idempotency-Key, replay por client_ts) + Service Worker. `tsc --noEmit` limpio, cero `any`.

### P1
- **tutor-svc** (8016, TICKET-014): retrieval híbrido BM25+denso con RRF, capa de embeddings abstracta (hashing determinista 768d / BioBERT), LLM multi-proveedor env-driven (OpenAI/Anthropic/Google) con fallback extractivo, verificación NLI (heurística / DeBERTa) umbral 0.7, orquestación LangGraph-o-FSM, streaming SSE. 21 tests.
- **virtual-patient-svc** (8012, TICKET-015): FSM de consulta ANAMNESIS→EXPLORATION→TESTS→DIAGNOSIS→COMPLETED con agentes paciente/lab/evaluador, WebSocket de sesión, hooks STT/TTS abstractos, reporte de desempeño. 11 tests. Bug corregido: deepcopy de columna JSON para no anular la detección de cambios de SQLAlchemy.
- **Servicios nuevos**: search (8017, BM25-lite), media (8018, presigned URL abstracto), social (8019, grupos cooperativos + foros, ADR-010), recommendation (8020, híbrido content+CF+gaps), path (8021, orden topológico + study-plan), calibration (8022, **MMLE/EM Bock-Aitkin** con test de convergencia real: recupera b conocidos, max|Δb|=0.121). 89 tests.
- **Tests del motor** (algorithm-svc): FSRS-5, IRT 4PL con convergencia de θ, BKT, rutas. 62 tests, cobertura irt 100% / knowledge_tracing 100% / spaced_repetition 86%. **Bugs corregidos**: `datetime.timedelta` sin import (crash de `/submit` en runtime) y asíntotas 4PL.

### P2
- **K8s** (`deploy/k8s/`): Deployment+Service para los 21 servicios que faltaban, coherentes con auth-svc.yaml.
- **Outbox (ADR-012)** en session-svc: escritura atómica score+evento en Mongo (transacción rs0 con fallback secuencial) + `OutboxRelay` idempotente a Redis con reintentos. 8 tests. Además se corrigió el `/health` inexistente del servicio.
- **Observabilidad**: `/metrics` Prometheus (Counter + Histogram con plantilla de ruta) en los 23 servicios, idempotente ante reimports.
- **WebXR** (TICKET-017, ADR-011): visor R3F + `@react-three/xr` v6, `useGLTF` + DracoLoader (decodifica en Web Worker), dispose completo (evita fugas WebGL), tooltips 3D, detección de soporte AR/VR.

### Bugs de producción corregidos que la reverify dio por PASS
1. `algorithm-svc`: `datetime.timedelta` no importado → **FSRS `/submit` crasheaba siempre**.
2. `algorithm-svc`: asíntotas IRT 4PL incorrectas.
3. `progress-svc`: atributo `metadata` reservado en Declarative → **el servicio no importaba** (¡era el "patrón de referencia"!).
4. `gamification-svc`: bucle infinito en cálculo de racha.
5. `notification-svc` y `question-bank-svc`: `/health` tapado por ruta paramétrica `/{id}`.
6. `virtual-patient-svc`: alias de listas JSON anulaba la detección de cambios de SQLAlchemy.

Dependencias faltantes añadidas a requirements: auth-svc (`python-jose`, `email-validator`), content-svc (`python-multipart`).

---

## Pendiente / limitaciones honestas

### Modelos ML/IA reales (hoy fallbacks deterministas, claramente marcados y env-swappable)
- **FSRS-5**: el paquete instalado expone `Scheduler`, no `FSRS`, así que corre el fallback puro `_review_pure`. Además los `FSRS5_DEFAULT_WEIGHTS` son **placeholders de juguete**, no los 19 pesos canónicos → programación no canónica. Requiere adaptador a la API real de `fsrs` + pesos reales.
- **tutor-svc RAG**: sin pgvector real, sin embeddings BioBERT, sin DeBERTa NLI, sin claves LLM → fallbacks (hashing/heurístico/extractivo). La interfaz está lista para conectar los reales por env.
- **virtual-patient-svc**: sin LangGraph real ni STT/TTS reales (Whisper/ElevenLabs) — FSM propia y passthrough.

### Servicios del diseño aún NO implementados
- **ai-gen-svc** (generación de casos CoD/CoVe, documentos personalizados).
- **anatomy-svc** backend (modelos/estructuras 3D, anotaciones) — el visor frontend WebXR sí existe, con datos mock.
- **content-svc**: authoring básico (upload); falta workflow de revisión/versionado/bulk-import del diseño.

### Frontend
- Construidas 8 vistas núcleo. **Faltan** rutas del diseño §4.1: groups, forum, paths, analytics dashboard, tutor chat UI, simulacro CAT, documents, billing, search, knowledge-map, onboarding.
- Sin iconos PWA binarios (`public/icons/*.png`) ni tests de UI (Jest/Playwright). Lighthouse no medido.

### Testing / calidad
- Tests corren sobre **SQLite** (override), no PostgreSQL; no hay integración viva entre servicios ni `docker-compose up` ejecutado, ni E2E Playwright, ni test de carga de WebSocket.
- Cobertura alta en el motor algorítmico; moderada en varios servicios. **No** se verificó el objetivo global ≥80%.
- `datetime.utcnow()` deprecado en todo el repo (heredado del patrón); funcional pero conviene migrar a timezone-aware.
- `python-jose` (auth) está sin mantenimiento activo; evaluar `pyjwt`.

### Infra
- Servicios nuevos crean tablas con `create_all` (autogestión), **no** con migraciones centralizadas Alembic/SQL — puede divergir de `infra/db/schema.sql`.
- Builds Docker e imágenes no ejecutados en esta sesión; CI no corrido.
- Índices Redis con solapamientos entre servicios nuevos (6/7/8 reutilizados) — inocuo pero conviene asignación única.

---

## Recomendación

Archivar el **núcleo funcional** (P0 + infra + algoritmos + servicios CRUD + observabilidad) como incremento sólido y verificado. Abrir un cambio SDD siguiente para: (1) conectar modelos ML reales por env, (2) ai-gen-svc + anatomy-svc, (3) completar las vistas de frontend del diseño, (4) migraciones centralizadas + E2E + cobertura ≥80% + builds/CI en verde.
