# SDD Archive Report — MIR EdTech de Frontera

**Change**: `mir-edtech-frontier-platform`
**Fecha de cierre**: 2026-07-04
**Modo**: **Flat-file + Engram** — este proyecto no usa `openspec/changes/`; los artefactos
son archivos `sdd-*.md` en la raíz del repo más memoria persistente en Engram (proyecto `mir`).
No hay delta specs que mergear: `spec-v1-algorithmic-engine.md`, `spec-v2-product-layer.md` y
`spec-v3-ai-generative.md` ya son la fuente de verdad (main specs) desde su creación en la fase
Spec, y ya referencian su estado de implementación a `spec-status-matrix.md`. El "sync" de esta
fase consiste en confirmar esa referencia y dejar constancia formal de cierre — no hubo merge
destructivo de ningún archivo.

---

## Veredicto que habilita el archive

**PASS**, heredado de [`sdd-verify-3.md`](sdd-verify-3.md) (tercera y última pasada de verify,
2026-07-04): *"validación viva end-to-end demostrada. El sistema arranca contra infraestructura
real, un flujo de usuario completo funciona a través del gateway, y los modelos ML dejan de ser
placeholders."*

- **270 tests, 0 fallos**, en 25 servicios (+ frontend `tsc --noEmit` limpio).
- **Smoke e2e vivo 10/10** (`scripts/smoke-e2e.sh`) contra infraestructura real en Podman:
  PostgreSQL 16 + TimescaleDB + pgvector, MongoDB 7 (`rs0`), Redis 7.
- **0 issues CRÍTICOS** abiertos en verify-3 (los 5 críticos originales de `sdd-verify.md` fueron
  corregidos y confirmados en `sdd-reverify.md`, 2026-06-29).
- Pendientes documentados son honestos y no bloqueantes (ver §"Pendientes heredados" abajo) —
  cumple la condición de archivo: **no archivar con CRÍTICOS abiertos**, y no los hay.

Cadena de verificación completa: `sdd-verify.md` (estructural, 2026-06-29) → `sdd-reverify.md`
(5 fixes críticos confirmados, 2026-06-29) → `sdd-verify-2.md` (tests reales sobre SQLite, estado
honesto, 2026-07-04) → `sdd-verify-3.md` (**validación viva e2e + modelos reales, PASS final**,
2026-07-04).

---

## Specs sincronizadas

| Spec | RFs | Acción |
|---|---|---|
| `spec-v1-algorithmic-engine.md` | RF-01 a RF-25 (FSRS-5, CAT/IRT 4PL, DKT-lite, banco + auto-calibración + fatiga) | Finalizada (fuente de verdad, estado en `spec-status-matrix.md`) |
| `spec-v2-product-layer.md` | RF-26 a RF-106 (social, gamificación, media, notificaciones, onboarding, búsqueda, pagos, analytics, paths, recomendación, auth avanzada, authoring) | Finalizada (fuente de verdad, estado en `spec-status-matrix.md`) |
| `spec-v3-ai-generative.md` | RF-107 a RF-152 (anatomía 3D, tutor IA RAG, generación de casos clínicos, documentos personalizados, imágenes médicas F2) | Finalizada (fuente de verdad, estado en `spec-status-matrix.md`) |

Las tres specs llevan desde esta pasada la línea de cabecera *"Estado de implementación (archive,
2026-07-04): ver `spec-status-matrix.md`"*, que es la matriz de estado por clúster de dominio
(152 RFs, granularidad heredada de `sdd-verify-2.md`/`sdd-verify-3.md`). No se reescribió ningún
requisito funcional de las specs originales — son el contrato; la matriz es el anexo de estado.

**Resumen de `spec-status-matrix.md`** (21 clústeres de dominio):

| Estado | Clústeres | RFs aprox. |
|---|:---:|---:|
| ✅ Implementado | 2 / 21 | RF-90–92 (recommendation-engine), RF-119–131 (tutor IA RAG) — ~16 RFs |
| ⚠️ Parcial / fallback determinista | 14 / 21 | mayoría de v1 y v2 — ~116 RFs |
| 🔲 No implementado | 5 / 21 | onboarding, auth avanzada, authoring, documentos personalizados, imágenes IA (F2, diferido por diseño) — ~40 RFs |

---

## Qué entregó el ciclo (resumen de `CHANGELOG.md` [0.1.0])

24 commits desde la baseline `24d9331` (scaffold post-design). Hitos principales:

- **Infraestructura viva**: Podman rootless (`deploy/podman/infra-compose.yml`) con PostgreSQL
  `timescaledb-ha:pg16` (incluye pgvector), MongoDB `rs0`, Redis 7; `scripts/smoke-e2e.sh`
  reproducible; scripts de ciclo de vida (`dev-up`/`dev-down`/`restart-svc`/`health-check`).
- **Migraciones centralizadas** `000002_service_tables` (37 tablas de microservicios +
  `rag_embeddings`) generadas desde metadata SQLAlchemy real, con runner `db-migrate.sh`.
- **FSRS-5 real**: adopción de `py-fsrs` `Scheduler` + 19 pesos canónicos, sustituyendo los
  placeholders previos; validado en vivo (`stability=15.6911`).
- **pgvector real** en `tutor-svc`: tabla `rag_embeddings` + índice HNSW + búsqueda coseno,
  ingest de documentos, fallback en memoria conservado.
- **ai-gen-svc** (8024, nuevo): generación de casos clínicos con Chain of Density (3 pasadas) +
  Chain of Verification (consistencia clínica), fallback determinista por especialidad.
- **anatomy-svc** (8023, nuevo): backend del catálogo 3D que alimenta el visor WebXR, sustituyendo
  el mock del frontend.
- **25 microservicios** en total (21 del diseño original + los nuevos ai-gen/anatomy + gateway),
  con persistencia PostgreSQL real en los dominios que antes usaban dicts en memoria
  (gamification, notification, analytics, billing), `study-svc` orquestador, `session-svc` con
  Outbox pattern (ADR-012), `tutor-svc` con RAG híbrido (BM25+denso+RRF) + NLI + SSE,
  `virtual-patient-svc` con FSM de consulta, y los servicios de `search`/`media`/`social`/
  `recommendation`/`path`/`calibration`.
- **Frontend PWA**: offline-first (Dexie + Service Worker), login/registro, `/today`, repaso
  FSRS, examen tutor/simulacro, panel personal-best, chat del tutor con streaming SSE real
  (fetch + `ReadableStream`), anatomía 3D WebXR (R3F + Draco) conectada al backend `anatomy-svc`
  con fallback al mock, iconos PWA generados.
- **Observabilidad**: endpoint `/metrics` (Prometheus) en los 23 microservicios aplicables.
- **K8s**: manifests Deployment+Service para los servicios del diseño.
- **3 bugs de producción** solo detectables en ejecución viva, corregidos: DSN asyncpg en
  `auth-svc`, mezcla naive/aware de datetimes en `study-svc`, falta de `create_all` en
  `progress-svc`.
- **Documentación de ingeniería** (`docs/`): `architecture.md` (diagramas Mermaid de la
  arquitectura real, no aspiracional), `services.md` (tabla de rutas del gateway y estado por
  servicio), `development.md` (guía de entorno local + gotchas de Podman/Mongo), `pending.md`
  (backlog priorizado P0/P1/P2 para el próximo ciclo).

---

## Completitud de tasks (`sdd-tasks.md`)

`sdd-tasks.md` define **17 tickets en 4 Milestones**. El propio documento nunca fue actualizado
campo a campo (todos los milestones siguen marcados "Estado: Pendiente" en su cabecera literal),
así que la completitud real se toma de `sdd-artifacts-index.md` y de los reportes de verify:

| Milestone | Tickets | Estado observado |
|---|---|---|
| M1 — Core Foundation & Database | TICKET-001…005 (monorepo/infra, migraciones, auth-svc, gateway+BFF, session-svc) | ✅ Completo — confirmado en vivo (registro/login/JWKS/session room en smoke e2e) |
| M2 — Algorithmic Core | TICKET-006…009 (FSRS-5, CAT/IRT, DKT-lite, fatiga) | ✅ Núcleo algorítmico completo con modelos reales; ⚠️ integraciones cruzadas (tope diario por fatiga, re-optimización por usuario, batch nocturno de calibración) parciales — ver `spec-status-matrix.md` RF-03/RF-04/RF-22 |
| M3 — Product & Gamification | TICKET-010…013 (study-svc, PWA frontend, gamification-svc, billing-svc) | ✅ Backends completos y persistentes; ⚠️ frontend con solo 8 vistas núcleo — faltan analytics/groups/paths/onboarding/billing en `apps/web` |
| M4 — AI & Frontier Features | TICKET-014…017 (tutor RAG, virtual-patient VSP, modo commute NLI, WebXR anatomía) | ✅ tutor-svc y WebXR completos y validados en vivo; ⚠️ virtual-patient sin STT/TTS/LangGraph reales; modo commute (`nli-svc`) sin LLM real conectado |

**Lectura agregada**: los 17/17 tickets tienen entregable funcional (servicio + tests + al menos
una validación), pero a nivel de requisito individual (RF) la matriz de estado marca 14/21
clústeres como parciales con fallback determinista — el detalle exacto está en
`spec-status-matrix.md`, no se re-audita aquí para evitar duplicar precisión no verificada a
ese grano.

---

## Pendientes heredados (backlog del próximo ciclo SDD, NO bloqueadores)

Consolidados en [`docs/pending.md`](docs/pending.md), con prioridad orientativa:

- **P0 — antes de exponer a usuarios reales**: rutas de UI del diseño sin construir (analytics
  dashboard, groups/forum, paths, onboarding, billing, simulacro CAT, documents, search,
  knowledge-map — varios backends ya existen); `ai-gen-svc` sin proveedor LLM real conectado
  (`_RealProviderBase.densify` lanza `NotImplementedError`, siempre corre plantillas); falta
  suite de integración servicio-a-servicio contra infra real más allá del smoke e2e de 10 pasos;
  no existe suite E2E de navegador (Playwright).
- **P1 — modelos reales y activación por env**: BioBERT/DeBERTa/Whisper no descargados en este
  entorno (coste CPU) — adaptadores probados y activables por env, pendientes de validar con
  GPU; `virtual-patient-svc` sin STT/TTS reales ni LangGraph real; `nli-svc` con `OPENAI_API_KEY`
  declarada pero no conectada; dispatch real de notificaciones (push/email) ausente;
  `content-svc`/`media-svc` solo con storage local (sin CDN/transcodificación real).
- **P2 — deuda técnica e infraestructura**: cobertura ≥80% no medida formalmente (sin
  `pytest-cov` centralizado ni gate en CI); `datetime.utcnow()` deprecado presente; imágenes
  Docker/Podman de los servicios no construidas ni validadas en CI; varias `REDIS_URL`
  declaradas sin uso real; `python-jose` sin mantenimiento activo (evaluar `pyjwt`); Mongo
  replica set atado a `localhost` (solo dev).

Recomendación heredada de `sdd-verify-3.md` y `docs/pending.md` para el **siguiente cambio SDD**:
(1) completar las rutas de UI del diseño, (2) activar y validar los modelos pesados por env con
GPU real, (3) suite de integración servicio-a-servicio + E2E Playwright + cobertura ≥80% + build
de imágenes y CI en verde, (4) completar `ai-gen-svc` con un proveedor LLM real.

---

## Trazabilidad — Engram (proyecto `mir`)

Observation IDs localizados por `mem_search` bajo el proyecto `mir` (topic keys `sdd/mir-edtech-*`
y observaciones libres de las sesiones del ciclo):

| Fase | Observation ID(s) | Tipo | Nota |
|---|---|---|---|
| Propose + Spec (v1/v2) | `#260` | config | Artefactos guardados en disco: índice, proposal, spec v1/v2, schema ER |
| Design + Tasks | `#266` | session_summary | Diseño de 20 servicios + backlog de 17 tickets/4 milestones |
| Verify (1ª pasada, estructural) | `#289` | architecture (`sdd/mir-edtech-frontier-platform/verify-report`) | 17 tickets auditados contra specs/design |
| Apply — fixes de los 5 críticos | `#295`, `#296` | bugfix | FSRS-5, IRT 4PL, billing-svc, tests, ADR-010 |
| Re-verify (críticos confirmados) | `#299`, `#300` | architecture / bugfix | Los 5 fixes críticos confirmados PASS |
| Auditoría previa a 2ª pasada | `#387` | discovery | Plan real ~50%, lanzamiento de agente en background |
| Apply — verify-2 wave | `#391`, `#392`, `#393` | session_summary / discovery | 235 tests, 23 servicios, PWA 8 vistas, K8s, outbox, WebXR |
| Decisión infra (Podman) + lanzamiento 3ª pasada | `#394` | config | Podman rootless por falta de Docker en WSL2 |
| Apply — verify-3 wave (validación viva) | `#395`, `#396`, `#397` | session_summary / discovery | e2e vivo 10/10, FSRS-5 canónico, pgvector real, 270 tests |

Este propio reporte de archive se persiste como `#398` (architecture) en el topic_key
`sdd/mir-edtech-frontier-platform/archive-report`, cerrando la cadena de trazabilidad.

---

## SDD Cycle Complete

El ciclo `mir-edtech-frontier-platform` queda **planificado, implementado, verificado (PASS) y
archivado**. Las specs v1/v2/v3 son la fuente de verdad vigente; `spec-status-matrix.md` documenta
su estado real de implementación; `docs/pending.md` es el backlog priorizado para abrir el
siguiente ciclo SDD. Listo para el próximo `explore`/`propose` sobre este backlog.
