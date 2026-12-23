# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
Este proyecto aún no sigue Semantic Versioning estricto (fase de desarrollo activo pre-1.0).

## [0.1.0] — 2026-07-04

Primer incremento archivado del ciclo SDD (`mir-edtech-frontier-platform`). 24 commits desde la
baseline `d92fda2` (scaffold inicial post-design). Ver `sdd-archive.md` para el cierre formal y
`sdd-verify-3.md` para la evidencia de validación viva.

### Infraestructura

- Validación viva end-to-end con Podman rootless: `deploy/podman/infra-compose.yml`
  (PostgreSQL `timescaledb-ha:pg16` con pgvector, MongoDB `rs0`, Redis 7) + `scripts/smoke-e2e.sh`
  reproducible (`2f7b724`).
- Migraciones SQL centralizadas `000002_service_tables` (37 tablas de microservicios +
  `rag_embeddings`) generadas desde metadata SQLAlchemy real, con runner `scripts/db-migrate.sh`
  (up/down/status) (`68b74a7`).
- `.gitignore` añadido y `__pycache__` versionado eliminado; `lucide-react` fijado para
  compatibilidad con React 19 (`3ab2091`).
- Manifests K8s (`deploy/k8s/`) para los servicios que faltaban, coherentes con
  `auth-svc.yaml` (`c48e9d1`).

### Algoritmos

- Corrección de bugs críticos en `algorithm-svc`: crash de FSRS-5 (`datetime.timedelta` sin
  importar) y asíntotas incorrectas del IRT 4PL; suite ampliada a 62 tests (`65f99a3`).
- FSRS-5 real: adopción de `py-fsrs` `Scheduler` + los 19 pesos canónicos (`DEFAULT_PARAMETERS`),
  sustituyendo los pesos placeholder previos; tests validados contra valores reales del
  algoritmo (`6b007ca`).

### Servicios

- `study-svc` (8015): orquestador de flujo de examen (tutor/simulacro/repaso), integra
  `algorithm-svc` y publica eventos Redis, con persistencia PostgreSQL (`83b5c23`).
- `session-svc`: patrón *Transactional Outbox* (ADR-012) para consistencia MongoDB→Redis, y
  fix del endpoint `/health` que faltaba (`e7d73d1`).
- Enrutamiento del `gateway` corregido (leía `AUTH_SERVICE_URL` en vez de `AUTH_SVC_URL`) y
  mapa de segmentos ampliado a todos los microservicios (`c48e9d1`).
- Persistencia PostgreSQL real (antes dicts en memoria) en `gamification-svc`,
  `notification-svc`, `analytics-svc` y `billing-svc` (`a3418c4`).
- Servicios nuevos con persistencia y tests: `search-svc`, `media-svc`, `social-svc` (`1987a0f`);
  `recommendation-svc`, `path-svc`, `calibration-svc` (`fab0dd4`).
- `virtual-patient-svc`: FSM de consulta médica (anamnesis→exploración→pruebas→diagnóstico) con
  WebSocket de sesión y hooks STT/TTS (`35f21a0`).
- `tutor-svc`: tutor IA con retrieval híbrido (BM25 + denso + RRF), capa LLM multi-proveedor,
  verificación NLI y streaming SSE (`ca0c431`); retrieval vectorial real sobre pgvector
  (búsqueda coseno en PostgreSQL, HNSW) (`336fb71`).
- `ai-gen-svc` (8024, nuevo): generación de casos clínicos con Chain of Density + Chain of
  Verification, con fallback determinista por base de conocimiento clínica; `anatomy-svc`
  (8023, nuevo): backend del catálogo de modelos anatómicos 3D (`b21a4c2`).
- Reparación de 4 servicios que no importaban o no testeaban por bugs y dependencias
  faltantes (`bc89b13`).

### Frontend

- PWA de estudio con offline-first (Dexie/IndexedDB + Service Worker), login/registro,
  `/today`, repaso FSRS, examen tutor/simulacro, panel personal-best (`e4f3eb5`).
- Visor de anatomía 3D WebXR con React Three Fiber + compresión Draco (ADR-011) (`07e6135`).
- Chat del tutor con streaming SSE real (fetch + `ReadableStream`), iconos PWA generados, y
  vista de anatomía conectada al backend `anatomy-svc` con fallback al mock (`8821adf`).

### Observabilidad

- Endpoint `/metrics` (Prometheus, Counter + Histogram) expuesto en los 23 microservicios
  aplicables (`aa26655`).

### Validación

- `chore`: cableado de `tutor`/`search`/`media`/`social`/`recommendation`/`path`/`calibration`
  en `docker-compose.yml` y en el mapa de rutas del `gateway` (`f0c535d`).
- Test de integración de `tutor-svc` para pgvector hecho robusto ante tabla preexistente
  (`64e2752`).

### Documentación

- `sdd-verify-2.md`: reporte de verificación con ejecución real de tests (venv + npm/tsc) y
  estado honesto de pendientes (`7a9b3f1`).
- `sdd-verify-3.md`: reporte de validación viva end-to-end contra infraestructura real, modelos
  ML reales (FSRS-5, pgvector) y cierre de diseño (`d658b53`).

[0.1.0]: sdd-archive.md
