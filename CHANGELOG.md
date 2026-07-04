# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
Este proyecto aún no sigue Semantic Versioning estricto (fase de desarrollo activo pre-1.0).

## [0.1.0] — 2026-07-04

Primer incremento archivado del ciclo SDD (`mir-edtech-frontier-platform`). 24 commits desde la
baseline `24d9331` (scaffold inicial post-design). Ver `sdd-archive.md` para el cierre formal y
`sdd-verify-3.md` para la evidencia de validación viva.

### Infraestructura

- Validación viva end-to-end con Podman rootless: `deploy/podman/infra-compose.yml`
  (PostgreSQL `timescaledb-ha:pg16` con pgvector, MongoDB `rs0`, Redis 7) + `scripts/smoke-e2e.sh`
  reproducible (`cc6718c`).
- Migraciones SQL centralizadas `000002_service_tables` (37 tablas de microservicios +
  `rag_embeddings`) generadas desde metadata SQLAlchemy real, con runner `scripts/db-migrate.sh`
  (up/down/status) (`782a561`).
- `.gitignore` añadido y `__pycache__` versionado eliminado; `lucide-react` fijado para
  compatibilidad con React 19 (`6dce60b`).
- Manifests K8s (`deploy/k8s/`) para los servicios que faltaban, coherentes con
  `auth-svc.yaml` (`66dc54b`).

### Algoritmos

- Corrección de bugs críticos en `algorithm-svc`: crash de FSRS-5 (`datetime.timedelta` sin
  importar) y asíntotas incorrectas del IRT 4PL; suite ampliada a 62 tests (`c09fc71`).
- FSRS-5 real: adopción de `py-fsrs` `Scheduler` + los 19 pesos canónicos (`DEFAULT_PARAMETERS`),
  sustituyendo los pesos placeholder previos; tests validados contra valores reales del
  algoritmo (`fd3ab17`).

### Servicios

- `study-svc` (8015): orquestador de flujo de examen (tutor/simulacro/repaso), integra
  `algorithm-svc` y publica eventos Redis, con persistencia PostgreSQL (`7e2e33a`).
- `session-svc`: patrón *Transactional Outbox* (ADR-012) para consistencia MongoDB→Redis, y
  fix del endpoint `/health` que faltaba (`0332f92`).
- Enrutamiento del `gateway` corregido (leía `AUTH_SERVICE_URL` en vez de `AUTH_SVC_URL`) y
  mapa de segmentos ampliado a todos los microservicios (`66dc54b`).
- Persistencia PostgreSQL real (antes dicts en memoria) en `gamification-svc`,
  `notification-svc`, `analytics-svc` y `billing-svc` (`45a3453`).
- Servicios nuevos con persistencia y tests: `search-svc`, `media-svc`, `social-svc` (`a4b07a3`);
  `recommendation-svc`, `path-svc`, `calibration-svc` (`b6a1eed`).
- `virtual-patient-svc`: FSM de consulta médica (anamnesis→exploración→pruebas→diagnóstico) con
  WebSocket de sesión y hooks STT/TTS (`225567a`).
- `tutor-svc`: tutor IA con retrieval híbrido (BM25 + denso + RRF), capa LLM multi-proveedor,
  verificación NLI y streaming SSE (`8dee62f`); retrieval vectorial real sobre pgvector
  (búsqueda coseno en PostgreSQL, HNSW) (`a9e45ce`).
- `ai-gen-svc` (8024, nuevo): generación de casos clínicos con Chain of Density + Chain of
  Verification, con fallback determinista por base de conocimiento clínica; `anatomy-svc`
  (8023, nuevo): backend del catálogo de modelos anatómicos 3D (`1ec7936`).
- Reparación de 4 servicios que no importaban o no testeaban por bugs y dependencias
  faltantes (`f2aa10b`).

### Frontend

- PWA de estudio con offline-first (Dexie/IndexedDB + Service Worker), login/registro,
  `/today`, repaso FSRS, examen tutor/simulacro, panel personal-best (`cf0e1c2`).
- Visor de anatomía 3D WebXR con React Three Fiber + compresión Draco (ADR-011) (`03b8a7a`).
- Chat del tutor con streaming SSE real (fetch + `ReadableStream`), iconos PWA generados, y
  vista de anatomía conectada al backend `anatomy-svc` con fallback al mock (`088d7f7`).

### Observabilidad

- Endpoint `/metrics` (Prometheus, Counter + Histogram) expuesto en los 23 microservicios
  aplicables (`db9eaa1`).

### Validación

- `chore`: cableado de `tutor`/`search`/`media`/`social`/`recommendation`/`path`/`calibration`
  en `docker-compose.yml` y en el mapa de rutas del `gateway` (`abe6d1c`).
- Test de integración de `tutor-svc` para pgvector hecho robusto ante tabla preexistente
  (`22fd515`).

### Documentación

- `sdd-verify-2.md`: reporte de verificación con ejecución real de tests (venv + npm/tsc) y
  estado honesto de pendientes (`a9771e1`).
- `sdd-verify-3.md`: reporte de validación viva end-to-end contra infraestructura real, modelos
  ML reales (FSRS-5, pgvector) y cierre de diseño (`66e160e`).

[0.1.0]: sdd-archive.md
