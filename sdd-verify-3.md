# SDD Verification Report v3 — MIR EdTech de Frontera

**Change**: `mir-edtech-frontier-platform`
**Date**: 2026-07-04
**Mode**: **Validación viva** — infraestructura real en contenedores (Podman rootless) + servicios ejecutados con uvicorn + smoke e2e reproducible.
**Scope**: Tercera pasada autónoma sobre la baseline `7a9b3f1` (verify-2 PASS acotado). Objetivo: pasar de "los servicios importan y los tests pasan sobre SQLite" a **"el sistema funciona de verdad contra PostgreSQL/Mongo/Redis reales"**, más modelos ML reales (FSRS-5, pgvector) y cierre de diseño (migraciones, ai-gen-svc, anatomy-svc, rutas UI).

---

## Veredicto

**PASS — validación viva end-to-end demostrada.** El sistema arranca contra infraestructura real, un flujo de usuario completo funciona a través del gateway, y los modelos ML dejan de ser placeholders. Quedan pendientes honestos (abajo), sobre todo en rutas de UI del diseño y modelos pesados (BioBERT/DeBERTa/Whisper), que siguen tras adaptadores env-swappable.

### Comparación con la baseline

| Métrica | verify-2 (baseline) | verify-3 (esta pasada) |
|--------|----------------------|------------------------|
| Ejecución contra infra real | ninguna (solo SQLite en tests) | **PostgreSQL 16+TimescaleDB+pgvector, MongoDB rs0, Redis 7 (Podman)** |
| Smoke e2e vivo | inexistente | **`scripts/smoke-e2e.sh` — 10/10 pasos reales, reproducible** |
| FSRS | placeholders de juguete (stability=0.01) | **FSRS-5 real (`py-fsrs` Scheduler, 19 pesos canónicos)** |
| RAG vectorial | coseno en memoria (sin pgvector) | **pgvector real (HNSW, similitud coseno en PostgreSQL)** |
| Servicios del diseño | 19/20 (faltaban ai-gen, anatomy) | **21/20 — + ai-gen-svc (CoD+CoVe) y anatomy-svc** |
| Migraciones | `create_all` disperso | **centralizadas 000002 (37 tablas + rag_embeddings)** |
| Tests | 235 passed | **270 passed, 0 fail** (+6 FSRS, +4 pgvector, +19 ai-gen, +6 anatomy) |
| Rutas UI | 8 núcleo | + **tutor chat SSE**, anatomía servida por backend |

---

## Infraestructura viva (P0)

- **Podman 4.9.3 rootless** (no hay Docker en el WSL2). Compose de infra dedicado: `deploy/podman/infra-compose.yml`.
- **PostgreSQL**: imagen `timescale/timescaledb-ha:pg16` (elegida porque **incluye pgvector 0.8.3 + timescaledb 2.28.2**; la `timescaledb:latest-pg16` original NO trae pgvector).
- **MongoDB 7.0** con replica set `rs0` inicializado con host `localhost:27017` (para que los servicios en el host resuelvan los miembros).
- **Redis 7**.
- Los **23 microservicios NO se containerizan**: corren con uvicorn desde el `.venv` contra la infra, con env apuntando a `localhost` (scripts `scripts/dev-up.sh` / `dev-down.sh` / `restart-svc.sh` / `health-check.sh`).
- **11 servicios core levantados y sanos**: gateway, auth, session, algorithm, question-bank, progress, gamification, study, tutor, anatomy, ai-gen.

### Smoke e2e real (`scripts/smoke-e2e.sh`) — 10/10

Flujo verificado en vivo a través del **gateway** contra infra real:

1. ✅ **registro** → auth-svc → PostgreSQL (usuario persistido, UUID real)
2. ✅ **login** → JWT RS256 (676 chars)
3. ✅ **JWKS** → clave pública para verificación descentralizada
4. ✅ **crear examen** → study-svc → PostgreSQL
5. ✅ **submit respuesta** → study-svc ⇒ algorithm-svc (FSRS-5/IRT) ⇒ persistencia (stability=15.6911, valor canónico real)
6. ✅ **progress** refleja el evento → progress-svc → PostgreSQL
7. ✅ **gamification** refleja el evento → award-xp (xp=20, nivel=1)
8. ✅ **tutor /ask SSE** → streaming + citas + verificación NLI (nli_score≈0.98)
9. ✅ **tutor RAG ingest** → embeddings a pgvector (`backend=pgvector`)
10. ✅ **session room** → MongoDB rs0 (colección `rooms`)

### Bugs de producción corregidos en ejecución viva

La pasada anterior nunca ejecutó los servicios contra infra real; estos fallos solo aparecen en vivo:

1. **auth-svc — DSN incompatible con asyncpg**: usaba `asyncpg.connect(DATABASE_URL)` con un DSN de SQLAlchemy `postgresql+asyncpg://…`, que asyncpg rechaza. Se normaliza a DSN nativo (`Settings.ASYNCPG_DSN`). *Habría fallado también en producción.*
2. **study-svc — mezcla naive/aware**: `next_review` tz-aware de algorithm-svc contra columna `TIMESTAMP WITHOUT TIME ZONE` (y `created_at` naive) → `asyncpg.DataError`. `_parse_dt` normaliza a UTC-naive.
3. **progress-svc — sin `create_all`**: no tenía lifespan, así que `user_progress` no existía en vivo (los tests lo creaban en el conftest). Añadido lifespan idempotente (patrón hermano gamification/study).

---

## Modelos reales (P1)

### FSRS-5 real
- `py-fsrs` fijado a **5.x** (expone `Scheduler` + `DEFAULT_PARAMETERS` con los **19 pesos canónicos de FSRS-5**; la 6.x sería FSRS-6/21 pesos).
- `services/algorithm-svc/app/spaced_repetition.py` reescrito como adaptador sobre `Scheduler.review_card`: mapeo de estados (learning/review/relearning), ratings (Again/Hard/Good/Easy), retrievability con la curva de olvido FSRS-5. Interfaz `FSRS5Card`/`FSRS5Engine` conservada (rutas intactas).
- **Tests validan contra valores del algoritmo real**: estabilidad inicial = `w[rating-1]` (0.40255/1.18385/3.173/15.69105), orden de dificultad, crecimiento monótono de estabilidad e intervalos, transiciones de estado. algorithm-svc: **62→68 tests**.
- En vivo: `/submit` devuelve `stability=15.6911` (valor canónico "easy") en lugar de `0.01`.

### pgvector real (tutor-svc)
- `services/tutor-svc/app/pgvector_store.py`: extensión + tabla `rag_embeddings vector(768)` + índice **HNSW** coseno (correcto incluso con pocos vectores, a diferencia de IVFFlat). Búsqueda por operador `<=>`.
- `HybridRetriever` acepta un `vector_searcher` inyectable: con `VECTOR_BACKEND=pgvector` la pierna vectorial se resuelve en PostgreSQL y se fusiona con BM25 vía RRF. Fallback `memory` (coseno en Python) conservado para dev/test. Capa de embeddings sigue abstracta (hashing como fallback).
- Endpoint `POST /rag/documents` para ingest de documentos de prueba.
- **Validado en vivo**: ingest → `rag_embeddings`; una query SSE recupera el chunk recién ingestado como **cita top por coseno pgvector**.
- tutor-svc: **21→25 tests** (unit del cableado + integración viva `@pytest.mark.integration` del round-trip pgvector).

### Modelos pesados (no descargados, por diseño)
- **BioBERT** (embeddings), **DeBERTa** (NLI) y **Whisper/TTS** (virtual-patient) NO se descargan (inviable en CPU en este entorno). Sus adaptadores están probados con fallbacks deterministas y **activables por env** (`EMBEDDINGS_BACKEND=hf`, `NLI_BACKEND=hf`, claves LLM). Documentado como camino de activación, no como implementado en vivo.

---

## Cierre de diseño (P2)

### Migraciones centralizadas
- `infra/db/migrations/000002_service_tables.up.sql` / `.down.sql`: **37 tablas** de microservicios + `rag_embeddings`, generadas desde la metadata SQLAlchemy real de cada servicio (dialecto PostgreSQL) con `scripts/gen_migration.py`. Runner `scripts/db-migrate.sh` (up/down/status) con tabla `schema_migrations`.
- **Validadas**: 000001+000002 sobre BD limpia → 49 tablas; el down revierte a las 11 base.
- **Deriva documentada**: analytics-svc redefine `responses`/`fatigue_signals` (tablas base 000001); se omiten en 000002 (000001 es la fuente de verdad).

### ai-gen-svc (nuevo, 8024)
- Generación de casos clínicos MIR con **Chain of Density** (3 pasadas, cada una más densa) + **Chain of Verification** (consistencia clínica: opción correcta única, sin duplicados, coherencia terapéutica por solape de términos).
- Capa LLM abstracta env-driven (OpenAI/Anthropic/Google perezosos) con **fallback determinista** por base de conocimiento clínica (cardiología/nefrología/neumología/endocrinología). Persiste jobs (`ai_generation_jobs`); casos en estado `draft` para revisión médica.
- **19 tests**; verificado en vivo vía gateway (`cod_passes=3`, `cove_verified=true`).

### anatomy-svc (nuevo, 8023)
- Sirve el catálogo de modelos anatómicos 3D (corazón, polígono de Willis) que el visor WebXR consumía como mock, con la **misma forma de datos** que los tipos del frontend (camelCase: structures, primitives, layers, initialCamera). Persistencia PostgreSQL + seed idempotente.
- **6 tests**; el frontend (`/anatomy`) ahora obtiene el catálogo de este backend (vía serverFetch/gateway) con **fallback al mock** local.

### Rutas UI + PWA
- **Tutor chat (`/tutor`)**: chat con streaming SSE real (fetch+ReadableStream, ya que EventSource no admite POST). El BFF proxy se mejoró para **pasar el stream `text/event-stream` sin bufferizar**. Verificado extremo a extremo: web → BFF → gateway → tutor-svc.
- **Anatomía**: páginas conectadas al backend anatomy-svc (sustituye el mock como fuente de verdad).
- **Iconos PWA** (`public/icons/icon-192/512/maskable-512.png`) generados; el manifest ya no apunta a assets inexistentes.
- **Validación viva del frontend**: Next dev arranca; login vía BFF fija cookie; `/today`, `/tutor`, `/anatomy` → 200 autenticadas; `/anatomy` renderiza los modelos del backend; `/manifest.webmanifest` y los iconos → 200.
- `tsc --noEmit` limpio.

---

## Pendiente / limitaciones honestas

### Rutas UI del diseño aún sin construir
- **analytics dashboard, groups/forum, paths, onboarding, billing, simulacro CAT, documents, search, knowledge-map**: no implementadas en esta pasada (se priorizó tutor chat, que es la que conecta con el diferenciador IA ya funcional). Los backends de varias existen; falta la UI.

### Modelos pesados
- BioBERT / DeBERTa / Whisper / TTS: adaptadores probados con mocks, activables por env; **no ejecutados en vivo** (coste en CPU).
- virtual-patient-svc: FSM propia y passthrough STT/TTS (sin LangGraph/Whisper reales).

### Testing / calidad
- Los tests unitarios siguen sobre **SQLite**; la validación contra PostgreSQL real es vía el **smoke e2e** y el test de integración pgvector (`@pytest.mark.integration`). No hay suite de integración exhaustiva servicio-a-servicio ni E2E Playwright de navegador.
- Cobertura global ≥80% no medida formalmente.
- `datetime.utcnow()` deprecado sigue presente (heredado); funcional.
- 12 de los 23 servicios no se arrancaron en vivo en esta pasada (auth…tutor + anatomy/ai-gen sí); el resto solo se validó por tests + arranque previo.

### Infra
- Imágenes Docker/Podman de los servicios NO se construyeron (corren por uvicorn); CI no ejecutado.
- El replica set de Mongo se inicia a `localhost` (dev host); en despliegue real requeriría hostnames de red.

---

## Evidencia reproducible

```bash
source .venv/bin/activate
bash scripts/dev-up.sh          # infra podman + migraciones + 11 servicios core
bash scripts/health-check.sh    # 11/11 OK
bash scripts/smoke-e2e.sh       # 10/10 OK
bash scripts/dev-down.sh        # para servicios + infra
# Suite completa: por servicio, `cd services/<svc> && python -m pytest -q` → 270 passed, 0 fail
```

## Recomendación

Archivar el incremento: **validación viva + modelos reales (FSRS-5, pgvector) + ai-gen/anatomy + migraciones centralizadas**. Abrir el siguiente cambio SDD para: (1) completar las rutas de UI del diseño, (2) activar y validar los modelos pesados por env con GPU, (3) suite de integración servicio-a-servicio + E2E Playwright + cobertura ≥80% + build de imágenes y CI en verde.
