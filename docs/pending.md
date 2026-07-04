# Backlog pendiente (honesto)

Consolidado desde `sdd-verify-3.md` §"Pendiente / limitaciones honestas" más los
hallazgos de lectura de código de esta pasada de archivo. Prioridad orientativa
P0 (bloquea producción) → P2 (deuda técnica aceptable a corto plazo).

## P0 — Antes de exponer a usuarios reales

| Ítem | Detalle | Dónde |
|---|---|---|
| Rutas UI del diseño sin construir | analytics dashboard, groups/forum, paths, onboarding, billing, simulacro CAT, documents, search, knowledge-map. Los backends de varias ya existen (social-svc, path-svc, billing-svc, search-svc); falta la UI en `apps/web/src/app/(main)/`. | Frontend |
| `ai-gen-svc`: proveedores LLM reales sin implementar | `_RealProviderBase.densify` lanza `NotImplementedError` explícito — a diferencia de tutor-svc, configurar `OPENAI_API_KEY` etc. **no activa nada real**, siempre corre `TemplateCaseProvider`. | `services/ai-gen-svc/app/llm.py` |
| Suite de integración servicio-a-servicio | Los tests unitarios corren sobre SQLite; solo hay un test de integración real (pgvector en tutor-svc) y el smoke e2e de 10 pasos. No hay cobertura de los flujos cruzados (ej. progress/gamification tras un examen) contra infra real. | `scripts/smoke-e2e.sh` (ampliar) |
| E2E Playwright / navegador | No existe suite E2E de navegador; la validación de frontend en verify-3 fue manual (curl + inspección). | `apps/web` |

## P1 — Modelos reales y activación por env

| Ítem | Detalle | Dónde |
|---|---|---|
| BioBERT / DeBERTa / Whisper no descargados en vivo | Adaptadores probados con fallbacks deterministas, activables por env (`EMBEDDINGS_BACKEND=hf`, `NLI_BACKEND=hf`), pero no ejecutados en este entorno (coste CPU). Requiere GPU o entorno con presupuesto de cómputo para validar en vivo. | `tutor-svc` |
| `virtual-patient-svc`: sin STT/TTS reales | Solo existen `FallbackSTT`/`FallbackTTS` deterministas; `STT_BACKEND`/`TTS_BACKEND` no tienen contraparte real (Whisper/ElevenLabs) implementada. | `services/virtual-patient-svc/app/speech.py` |
| `virtual-patient-svc`: FSM propia, no LangGraph | Usa `langgraph` solo si está instalado (no está en requirements); corre siempre la máquina de estados propia por keyword-matching. Coherente con ADR-005 pero no es lo especificado literalmente. | `services/virtual-patient-svc/app/consultation_graph.py` |
| `nli-svc`: `OPENAI_API_KEY` sin conexión real | `parse_intent_llm` delega siempre en el parser local; la env var está declarada pero no invoca ningún LLM. | `services/nli-svc/app/config.py` |
| `notification-svc`: dispatch real ausente | Push (FCM/APNs) y email (SMTP) están comentados como "In production: dispatch to...". Hoy solo persiste en BD. | `services/notification-svc/app/routes.py` |
| `content-svc` / `media-svc`: solo backend local | `STORAGE_BACKEND=s3\|gcs` declarado pero sin implementación; `media-svc` tiene `LocalStorageBackend`/`NoopImageProcessor` hardcodeados (URLs simuladas, sin transcodificación WebP/AVIF real). | `services/content-svc`, `services/media-svc` |
| `wearables-svc`: umbrales hardcodeados | `FATIGUE_THRESHOLD_HRV`/`_STRESS` declarados en `config.py` pero no referenciados; los valores (85/70/50) están fijos en `fatigue_engine.py`. | `services/wearables-svc/app/fatigue_engine.py` |
| `calibration-svc`: cron nocturno stub | `app/worker.py::run_nightly` documenta el batch MMLE nocturno (ADR-009) pero es un no-op; el endpoint `POST /calibration/run` sí ejecuta el EM real de forma síncrona. | `services/calibration-svc/app/worker.py` |

## P2 — Deuda técnica e infraestructura

| Ítem | Detalle |
|---|---|
| Cobertura ≥80% no medida formalmente | Alta en el motor algorítmico (algorithm-svc), moderada/no medida en el resto. Sin `pytest-cov` centralizado ni gate en CI. |
| `datetime.utcnow()` deprecado | Presente en varios servicios (heredado); funcional pero conviene migrar a `datetime.now(UTC)`. |
| Imágenes Docker/Podman de los servicios no construidas | Los 25 servicios corren por `uvicorn` directo en desarrollo; no se ha validado el build de cada `Dockerfile` ni un `podman-compose` que los containerice. CI no ejecutado contra este flujo. |
| Redis declarado pero no usado en varios servicios | `billing-svc`, `search-svc`, `media-svc`, `social-svc`, `path-svc`, `calibration-svc`, `recommendation-svc`, `tutor-svc`, `progress-svc`, `gamification-svc`, `analytics-svc` tienen `REDIS_URL` en `config.py` sin uso real en el código — config muerta, limpiar o cablear. |
| `python-jose` sin mantenimiento activo | Usado en `auth-svc` para JWT; evaluar migración a `pyjwt`. |
| Mongo replica set atado a `localhost` | Válido solo para el flujo de desarrollo (servicios en el host); un despliegue real necesita hostnames de red entre contenedores. |
| Deriva de esquema documentada | `analytics-svc` redefine `responses`/`fatigue_signals` que ya existen en la migración base `000001`; se omiten conscientemente en `000002` (000001 es la fuente de verdad) — vigilar si diverge más. |

## Siguiente cambio SDD sugerido

Recomendación heredada de `sdd-verify-3.md`: abrir un nuevo ciclo SDD (propose→...)
para (1) completar las rutas de UI del diseño, (2) activar y validar los modelos
pesados por env con GPU real, (3) suite de integración servicio-a-servicio + E2E
Playwright + cobertura ≥80% + build de imágenes y CI en verde, (4) completar
`ai-gen-svc` con un proveedor LLM real.
