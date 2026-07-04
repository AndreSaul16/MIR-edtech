# SDD Artifacts Index — MIR EdTech de Frontera

> **Manifiesto de artefactos SDD generados hasta la fecha.**
> Cualquier herramienta AI (antigraviti, otro agente, etc.) puede leer este archivo
> para entender el estado del proyecto y dónde encontrar cada artefacto.

## Estado del ciclo SDD

```
explore ✅ → propose ✅ → spec ✅ (v1+v2+v3) → design ✅ → tasks ✅ → apply ✅ (núcleo + validación viva) → verify ✅ (v1/v2/v3) → archive ✅
```

**Ciclo SDD completo (2026-07-04).** Cierre formal en [`sdd-archive.md`](sdd-archive.md):
veredicto habilitante = PASS de `sdd-verify-3.md`, specs v1/v2/v3 sincronizadas con
`spec-status-matrix.md`, backlog del próximo ciclo consolidado en `docs/pending.md`.

## Progreso de apply (actualización 2026-07-04, 3ª sesión — validación viva)

**Suite global: 270 tests, 0 fallos, en 25 servicios. Frontend `tsc --noEmit` limpio.**
**Validación VIVA end-to-end contra infra real (Podman): smoke e2e 10/10.** Detalle en `sdd-verify-3.md`.

### Novedades de esta pasada (verify-3)
- [x] **Infra viva**: PostgreSQL 16+TimescaleDB+**pgvector**, MongoDB rs0, Redis 7 en Podman rootless; 11 servicios core con uvicorn contra infra real (`scripts/dev-up.sh`, `smoke-e2e.sh`)
- [x] **FSRS-5 real**: `py-fsrs` Scheduler + 19 pesos canónicos (sustituye placeholders); tests contra el algoritmo real (algorithm-svc 62→68)
- [x] **pgvector real** en tutor-svc: tabla `rag_embeddings` + HNSW + búsqueda coseno; ingest de documentos; fallback en memoria (tutor 21→25)
- [x] **ai-gen-svc** (8024): generación de casos clínicos CoD+CoVe con LLM abstracto + fallback determinista (19 tests)
- [x] **anatomy-svc** (8023): backend del catálogo 3D que consume el visor WebXR (6 tests); frontend conectado con fallback al mock
- [x] **Migraciones centralizadas** 000002 (37 tablas + rag_embeddings) generadas desde metadata SQLAlchemy; runner `db-migrate.sh`
- [x] **UI**: ruta tutor chat SSE + proxy BFF con passthrough de stream; iconos PWA
- [x] **3 bugs de runtime** corregidos solo detectables en vivo (auth DSN asyncpg, study naive/aware datetime, progress sin create_all)
- [ ] Pendiente honesto: rutas UI analytics/groups/paths/onboarding/billing; modelos pesados (BioBERT/DeBERTa/Whisper) por env; E2E Playwright; cobertura ≥80%

### P0 — Producto mínimo funcional (verify-2)

### P0 — Producto mínimo funcional
- [x] Gateway: routing corregido (bug env vars AUTH_SERVICE_URL vs AUTH_SVC_URL) + mapa de segmentos coherente con compose
- [x] study-svc (TICKET-010): servicio orquestador 8015, persistencia PostgreSQL, integra algorithm-svc + eventos Redis, 13 tests
- [x] Persistencia real: gamification/notification/analytics/billing → PostgreSQL (38 tests). progress-svc reparado (bug `metadata`)
- [x] gateway/main.py stale duplicado: ya no existe (verificado)
- [x] Frontend PWA (TICKET-011): scaffold + login/registro/today/repaso FSRS/examen tutor-simulacro/personal-best + offline-first (Dexie+SW). *Muchas rutas del diseño aún sin construir — ver verify-2*

### P1 — Diferenciadores IA
- [x] tutor-svc RAG (TICKET-014): BM25+denso+RRF + LLM multi-proveedor + NLI + SSE, con fallbacks deterministas env-swappable (21 tests)
- [x] virtual-patient-svc (TICKET-015): FSM de consulta + WebSocket + hooks STT/TTS (11 tests). *Sin LangGraph/STT/TTS reales (fallbacks)*
- [x] Servicios faltantes: search/media/social/recommendation/path/calibration (89 tests). *ai-gen-svc y anatomy-svc backend NO implementados*
- [x] Tests reales: algorithm-svc 62 (FSRS/IRT convergencia/BKT) + lógica de negocio por servicio. *Encontró y corrigió bugs de runtime*

### P2 — Producción
- [x] K8s: manifests Deployment+Service para los 21 servicios (deploy/k8s/)
- [x] Outbox pattern (ADR-012) en session-svc con relay Redis idempotente, 8 tests
- [x] Observabilidad: /metrics Prometheus en los 23 servicios (diseño §6.4)
- [x] WebXR frontend (TICKET-017, ADR-011): R3F + Draco + XR store, dispose correcto, typecheck limpio

## Artefactos en disco

| Fase | Archivo | Descripción | RFs |
|------|---------|-------------|-----|
| **Input** | `deep-research-report.md` | Investigación original — pain points MIR, soluciones IA-first | — |
| **Input** | `MIR research.md` | Investigación técnica — 6 pilares, 75 fuentes, librerías específicas | — |
| **Explore** | *(en engram memory)* | Análisis de ambos documentos, síntesis de oportunidades | — |
| **Propose** | `sdd-proposal.md` | RFC completo — visión, scope, stack, decisiones, riesgos, métricas | — |
| **Spec v1** | `spec-v1-algorithmic-engine.md` | Motor algorítmico: FSRS-5, CAT/IRT, DKT-lite, banco+autocalibración+fatiga | RF-01 a RF-25 |
| **Spec v2** | `spec-v2-product-layer.md` | Capa de producto: social, gamificación, media, notificaciones, onboarding, búsqueda, pagos, analytics, paths, recomendaciones, auth, authoring | RF-26 a RF-106 |
| **Spec v3** | `spec-v3-ai-generative.md` | Capa IA generativa: anatomía 3D (Three.js), tutor IA conversacional (RAG+LangGraph+NLI), generación casos clínicos (CoD+CoVe), documentos personalizados, gen imágenes médicas (F2) | RF-107 a RF-152 |
| **Schema** | `database-schema.md` | Diagrama ER Mermaid — 12 tablas PostgreSQL + TimescaleDB (motor algorítmico) | — |
| **Design** | `sdd-design.md` | Design doc completo: 20 servicios, frontend PWA+3D, MongoDB, LangGraph, infra cloud, seguridad, 8 diagramas Mermaid, 10 ADRs | RF-01 a RF-152 |
| **Tasks** | `sdd-tasks.md` | Backlog ágil de implementación desglosado en 4 Milestones y 17 tickets | RF-01 a RF-152 |
| **Apply (M1)** | `infra/db/migrations/` | Migraciones SQL iniciales (Up/Down) y configuración de Hypertables de TimescaleDB | — |
| **Apply (M1)** | `services/auth-svc/` | Microservicio de Autenticación y Autorización en FastAPI con Argon2id, JWT RS256 y JWKS | — |
| **Apply (M1)** | `services/gateway/` | API Gateway asíncrono en FastAPI con soporte para Streaming (SSE) y proxy transparente | — |
| **Apply (M1)** | `apps/web/` | BFF de Next.js 15 (App Router) con gestión segura de cookies HttpOnly y middleware de rutas | — |
| **Apply** | `services/` | 25 microservicios FastAPI (incl. ai-gen-svc 8024, anatomy-svc 8023) | RF-01 a RF-152 |
| **Apply** | `deploy/podman/infra-compose.yml` | Infra local Podman rootless (PostgreSQL+pgvector, Mongo rs0, Redis) | — |
| **Apply** | `scripts/` | dev-up/dev-down/restart-svc/health-check/db-migrate/gen_migration/**smoke-e2e** | — |
| **Apply** | `infra/db/migrations/000002_*` | Migraciones centralizadas de tablas de servicios (up/down) | — |
| **Verify** | `sdd-verify.md` / `sdd-reverify.md` | Validación estructural inicial | — |
| **Verify** | `sdd-verify-2.md` | 2ª pasada: tests reales sobre SQLite, estado honesto | — |
| **Verify** | `sdd-verify-3.md` | **3ª pasada: validación VIVA e2e + modelos reales (FSRS-5, pgvector)** | — |
| **Archive** | `sdd-archive.md` | Reporte de cierre del ciclo: veredicto habilitante, specs sincronizadas, changelog, completitud de tasks, pendientes heredados, trazabilidad engram | RF-01 a RF-152 |
| **Archive** | `spec-status-matrix.md` | Matriz de estado de implementación por clúster de dominio (anexo de las 3 specs) | RF-01 a RF-152 |
| **Archive** | `CHANGELOG.md` | Changelog del incremento `[0.1.0]` (Keep a Changelog) | — |
| **Archive** | `docs/architecture.md`, `docs/services.md`, `docs/development.md`, `docs/pending.md` | Documentación de ingeniería de la arquitectura real implementada + backlog priorizado | — |

## Pendiente de crear

Todos los artefactos del ciclo SDD `mir-edtech-frontier-platform` están creados; el ciclo está
cerrado (ver `sdd-archive.md`). El único "pendiente de crear" real es funcionalidad de producto,
no artefactos SDD — queda como backlog priorizado en `docs/pending.md` para el próximo ciclo:

| Prioridad | Pendiente | Descripción |
|------|-----------|-------------|
| P0 | *(UI)* | Rutas de UI del diseño aún sin construir (analytics, groups, paths, onboarding, billing, simulacro CAT, documents, search, knowledge-map) |
| P0 | `ai-gen-svc` LLM real | Proveedores LLM reales no implementados (`NotImplementedError` explícito); siempre corre plantillas deterministas |
| P0/P1 | Testing | Suite de integración servicio-a-servicio, E2E Playwright, cobertura ≥80% |
| P1 | Modelos pesados | BioBERT/DeBERTa/Whisper activables por env, no ejecutados en vivo (coste CPU) |

## Decisiones clave resueltas

1. **Banco de preguntas**: Mixto — UGC médico (médicos añaden preguntas) + fuentes abiertas (exámenes oficiales). Sistema IA-first con automejora.
2. **Expertise médico**: Disponible — médicos validan contenido y calibran ítems IRT.
3. **Gamificación**: Auto-comparación como motor principal (tu yo del pasado). Social positiva (grupos colaborativos, kudos, no competitivo tóxico).
4. **Sesiones multiusuario**: MongoDB (NoSQL) para tiempo real. PostgreSQL para datos relacionales.
5. **Stack**: Next.js 15 + React 19 + Tailwind 4 (PWA) / Python FastAPI / PostgreSQL + TimescaleDB + MongoDB + Redis.

## Stack tecnológico

```
Frontend:  Next.js 15 (App Router) + React 19 (Compiler) + Tailwind 4 + Zustand 5 + Zod 4
Backend:   Python FastAPI (servicios desacoplados por pilar)
Datos:     PostgreSQL 16 + TimescaleDB + MongoDB (sesiones RT) + Redis 7
           pgvector (RAG embeddings — BioBERT 768 dims)
ML:        py-fsrs (FSRS-5) + catsim (IRT 4PL) + pyKT (DKT) + scikit-learn (fatiga)
           RAGFlow + BioBERT + BM25 + RRF (RAG médico)
           NLI: DeBERTa-v3-large-mnli (verificación anti-alucinación)
           LLM: GPT-4 / Claude / MedLM (capa abstracta multi-proveedor)
3D:        Three.js + @react-three/fiber + @react-three/drei (anatomía interactiva)
Auth:      JWT RS256 + Argon2id + OAuth (Google/Apple) + MFA TOTP
Infra:     PWA offline-first (Service Workers + IndexedDB) + CDN (media + modelos 3D)
```

## Cómo continuar

El ciclo SDD `mir-edtech-frontier-platform` está **completo y archivado**
(`sdd-archive.md`, 2026-07-04). Si eres una herramienta AI retomando este proyecto para abrir el
**siguiente ciclo SDD**:

1. **Lee el cierre del ciclo anterior** — `sdd-archive.md` (veredicto, qué se entregó, pendientes)
2. **Lee el backlog priorizado** — `docs/pending.md` (P0/P1/P2 — de aquí sale la próxima propuesta)
3. **Lee el estado real de implementación** — `spec-status-matrix.md` (qué RFs están ✅/⚠️/🔲)
4. **Lee las specs vigentes** — `spec-v1-algorithmic-engine.md` + `spec-v2-product-layer.md` + `spec-v3-ai-generative.md` (RF-01 a RF-152, siguen siendo la fuente de verdad)
5. **Lee la arquitectura real** — `docs/architecture.md` + `docs/services.md` (no `sdd-design.md` a ciegas, que incluye aspiracional no implementado)
6. **Consulta engram memory** — proyecto `mir`, topic_keys `sdd/mir-edtech-frontier-platform/*`
7. **Siguiente fase**: Explore/Propose sobre el backlog de `docs/pending.md` (nuevo change name)
