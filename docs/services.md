# Servicios — MIR EdTech

25 microservicios FastAPI (Python) + 1 gateway. Todos exponen `GET /health` (o
`/api/v1/<segmento>/health`) y `GET /metrics` (Prometheus). Verificado leyendo
`app/main.py` / `app/routes.py` / `app/config.py` de cada servicio — no hay datos
inventados; donde una env var está declarada pero no se usa realmente, se indica
explícitamente (ver también [`pending.md`](pending.md)).

> Convención de puertos: `800N` en orden de creación histórica (auth=8001 ...
> ai-gen=8024). El `gateway` (8000) es el único punto de entrada público — resuelve
> `/api/v1/<segmento>/...` contra el microservicio dueño de ese segmento.

## Tabla de rutas del gateway

`services/gateway/app/main.py` — diccionario `_ROUTES` (segmento → env var → default):

| Segmento | Servicio | Puerto | Env var override |
|---|---|---|---|
| `auth` | auth-svc | 8001 | `AUTH_SVC_URL` |
| `sessions` | session-svc | 8002 | `SESSION_SVC_URL` |
| `nli` | nli-svc | 8003 | `NLI_SVC_URL` |
| `algorithm` | algorithm-svc | 8004 | `ALGORITHM_SVC_URL` |
| `questions` | question-bank-svc | 8005 | `QUESTION_SVC_URL` |
| `content` | content-svc | 8006 | `CONTENT_SVC_URL` |
| `progress` | progress-svc | 8007 | `PROGRESS_SVC_URL` |
| `wearables` | wearables-svc | 8008 | `WEARABLES_SVC_URL` |
| `gamification` | gamification-svc | 8009 | `GAMIFICATION_SVC_URL` |
| `notifications` | notification-svc | 8010 | `NOTIFICATION_SVC_URL` |
| `analytics` | analytics-svc | 8011 | `ANALYTICS_SVC_URL` |
| `virtual-patient` | virtual-patient-svc | 8012 | `VIRTUAL_PATIENT_SVC_URL` |
| `webxr` | webxr-svc | 8013 | `WEBXR_SVC_URL` |
| `billing` | billing-svc | 8014 | `BILLING_SVC_URL` |
| `study` | study-svc | 8015 | `STUDY_SVC_URL` |
| `tutor` | tutor-svc | 8016 | `TUTOR_SVC_URL` |
| `search` | search-svc | 8017 | `SEARCH_SVC_URL` |
| `media` | media-svc | 8018 | `MEDIA_SVC_URL` |
| `social` | social-svc | 8019 | `SOCIAL_SVC_URL` |
| `recommendations` | recommendation-svc | 8020 | `RECOMMENDATION_SVC_URL` |
| `paths` | path-svc | 8021 | `PATH_SVC_URL` |
| `calibration` | calibration-svc | 8022 | `CALIBRATION_SVC_URL` |
| `anatomy` | anatomy-svc | 8023 | `ANATOMY_SVC_URL` |
| `ai` | ai-gen-svc | 8024 | `AI_GEN_SVC_URL` |

El gateway (`app/main.py`) es un proxy inverso puro sin lógica de negocio: valida el
patrón `api/v1/<segmento>/...`, resuelve el host destino y reenvía con
`httpx.AsyncClient` en modo streaming (`aiter_raw`) para soportar SSE (tutor-svc) sin
bufferizar. Ninguno de los 25 servicios llama a otro por HTTP salvo las excepciones
listadas en la tabla (columna Dependencias); la comunicación asíncrona entre servicios
es vía Redis pub/sub o el patrón outbox, no llamadas síncronas encadenadas.

## Los 25 servicios

| Servicio | Puerto | Responsabilidad | Endpoints principales | Dependencias | Activación por env |
|---|---|---|---|---|---|
| **auth-svc** | 8001 | Registro/login y emisión/verificación descentralizada de JWT | `POST /register`, `POST /login`, `GET /.well-known/jwks.json` | PostgreSQL (asyncpg, raw SQL); Argon2id (`argon2-cffi`); JWT RS256 (`python-jose`) | Sin `JWT_PRIVATE_KEY_PEM`/`JWT_PUBLIC_KEY_PEM`, genera un par RSA 2048 en memoria en cada arranque (solo dev) |
| **session-svc** | 8002 | Salas de estudio en tiempo real vía WebSocket + outbox de eventos | `POST /rooms`, `GET /rooms`, `WS /ws/session/{id}` | MongoDB (`motor`, colección `rooms`, replica set `rs0` con degradación a escritura secuencial); Redis pub/sub + `OutboxRelay` (ADR-012) | — |
| **nli-svc** | 8003 | Parseo de intención en lenguaje natural (modo "Hybrid Commute") | `POST /parse` | Sin BD; regex/heurística pura (`intent_parser.py`) | `OPENAI_API_KEY` declarada pero **no conectada**: `parse_intent_llm` delega siempre en el parser local, nunca llama a OpenAI |
| **algorithm-svc** | 8004 | Motor adaptativo: FSRS-5 (repetición espaciada) + BKT (dominio) + IRT 4PL (habilidad/selección de ítem) | `POST /submit`, `POST /recommend`, `GET /state/{user_id}` | Stateless, sin BD propia (el caller persiste); librería real `fsrs>=5.1,<6.0` (`Scheduler` + 19 pesos canónicos) | Si `py-fsrs` no está instalado, cae a `_review_pure` (FSRS manual); en la práctica no se activa porque la librería está fijada |
| **question-bank-svc** | 8005 | CRUD del banco de preguntas y recomendación por dificultad objetivo | CRUD `/questions`, `GET /search/recommend` | PostgreSQL (SQLAlchemy async) | — |
| **content-svc** | 8006 | Almacenamiento y servido de assets multimedia educativos | `POST /upload`, `GET /serve/{folder}/{filename}` | Filesystem local (`aiofiles`); sin BD | `STORAGE_BACKEND=local\|s3\|gcs` declarada, pero **solo `local` tiene código real** |
| **progress-svc** | 8007 | Progreso por skill/sesión y métricas "personal best" (ADR-010, sin comparación entre pares) | `POST /progress`, `GET /personal-best/{user_id}`, `POST /sessions` | PostgreSQL (SQLAlchemy async) | — |
| **wearables-svc** | 8008 | Cálculo de fatiga/atención desde biométricas de wearables (HRV, HR, estrés) | `POST /ingest`, `GET /forecast/{user_id}` | Sin BD conectada; fórmula determinista (`fatigue_engine.py`) | `FATIGUE_THRESHOLD_HRV`/`_STRESS` declaradas pero **no usadas** (umbrales hardcodeados) |
| **gamification-svc** | 8009 | XP, niveles y badges (rachas, sesiones perfectas, velocidad) | `POST /award-xp`, `GET /profile/{user_id}`, `GET /badges` | PostgreSQL (SQLAlchemy async) | — |
| **notification-svc** | 8010 | Notificaciones in-app/push/email y preferencias de usuario | `POST /send`, `GET /{user_id}`, `PUT /{user_id}/preferences` | PostgreSQL (SQLAlchemy async) | `SMTP_*` declaradas pero **el envío real está solo comentado**; hoy solo persiste en BD |
| **analytics-svc** | 8011 | Ingesta de eventos de respuesta y dashboards agregados | `POST /track-response`, `GET /dashboard/{user_id}`, `GET /cohort/{topic}` | PostgreSQL (SQLAlchemy async) | — |
| **virtual-patient-svc** | 8012 | Consulta médica simulada (anamnesis→exploración→pruebas→diagnóstico) con voz | `POST /cases`, `POST /sessions`, `WS /ws/session/{id}`, `GET /sessions/{id}/report` | PostgreSQL; Redis (presencia, degrada si no disponible); FSM propia (usa `langgraph` solo si está instalado, no está en requirements) | `STT_BACKEND`/`TTS_BACKEND` (default `fallback`) — solo existen `FallbackSTT`/`FallbackTTS` deterministas; sin Whisper/ElevenLabs reales |
| **webxr-svc** | 8013 | Catálogo de escenas WebXR y sesiones XR (progreso, interacciones) | `GET /scenes`, `POST /sessions/start`, `GET /device-check` | En memoria; catálogo estático | — |
| **billing-svc** | 8014 | Suscripciones freemium/premium y ciclo de pago Stripe | `POST /checkout`, `POST /webhook`, `GET /subscription/{user_id}`, `GET /usage/{user_id}` | PostgreSQL; SDK `stripe` (importado de forma perezosa) | Sin el paquete `stripe`, la verificación de firma del webhook se omite (no falla el arranque) |
| **study-svc** | 8015 | Orquesta exámenes/simulacros y el plan "Hoy" (due-reviews + nuevas) | `POST /exam/create`, `POST /exam/{id}/submit-answer`, `GET /today/{user_id}` | PostgreSQL; Redis pub/sub real (`RedisPublisher`); `httpx` → **algorithm-svc** (`POST /algorithm/submit`) | Degrada con gracia (`algorithm_available: bool`) si algorithm-svc no responde |
| **tutor-svc** | 8016 | Tutor médico con RAG híbrido (BM25+vector), verificación NLI y streaming SSE | `POST /conversations/{id}/messages` (SSE), `POST /rag/documents`, `POST /messages/{id}/feedback` | PostgreSQL + **pgvector** real (HNSW, coseno); BM25 propio + RRF; `graph.py` usa `langgraph` si está instalado, o FSM propia equivalente | `EMBEDDINGS_BACKEND=hash\|hf` (BioBERT real vía sentence-transformers) · `VECTOR_BACKEND=memory\|pgvector` · `NLI_BACKEND=heuristic\|hf` (DeBERTa-v3-MNLI real) · `LLM_PROVIDER=auto\|openai\|anthropic\|google\|echo` — **todos los backends reales están completamente implementados**, no solo detectados |
| **search-svc** | 8017 | Búsqueda full-text de items con ranking propio (BM25-lite) | `GET /search`, `GET /search/suggest`, `GET /browse/specialties` | PostgreSQL/SQLite; BM25-lite puro Python | — |
| **media-svc** | 8018 | Subida de media vía URLs presignadas | `POST /upload`, `POST /{id}/confirm`, `GET /items/{item_id}/media` | PostgreSQL; `LocalStorageBackend` hardcodeado (URLs simuladas, sin mover bytes reales) | Sin selector real de backend S3/GCS ni transcodificación WebP/AVIF pese a la interfaz abstracta |
| **social-svc** | 8019 | Grupos de estudio cooperativos, metas agregadas y foro | `POST /groups`, `GET /groups/{id}/feed`, `POST /forum/threads` | PostgreSQL; agregación cooperativa sin leaderboard (ADR-010) | — |
| **recommendation-svc** | 8020 | Recomendación híbrida de siguiente contenido (content-based + CF + gaps) | `POST /signals`, `GET /recommendations/next`, `GET /items/{id}/related` | PostgreSQL; `httpx` → **algorithm-svc** (`GET /algorithm/gaps`), con fallback local si no responde | Campo `gaps_source: "algorithm-svc"\|"local"` refleja el fallback (no es una env var explícita) |
| **path-svc** | 8021 | Rutas de aprendizaje con prerrequisitos (orden topológico) y plan semanal | `POST /paths`, `POST /paths/{id}/enroll`, `GET /me/study-plan` | PostgreSQL; algoritmo de grafos determinista (Kahn) | — |
| **calibration-svc** | 8022 | Auto-calibración IRT 4PL vía MMLE/EM (Bock-Aitkin) | `POST /calibration/run`, `GET /calibration/items/{id}` | PostgreSQL; `numpy`+`scipy` (`scipy.optimize.minimize`) — implementación estadística real, no un fallback | `app/worker.py` documenta un cron nocturno (`run_nightly`) que hoy es **stub no-op** |
| **anatomy-svc** | 8023 | Catálogo de modelos anatómicos 3D consumido por el visor WebXR | `GET /models`, `GET /models/{id}` | PostgreSQL; seed idempotente en `lifespan` | — |
| **ai-gen-svc** | 8024 | Generación de casos clínicos MIR: Chain of Density + Chain of Verification | `POST /generate-case`, `GET /generation-jobs/{id}` | PostgreSQL; base de conocimiento clínica hardcodeada (cardio/nefro/neumo/endocrino) | `LLM_PROVIDER=auto\|openai\|anthropic\|google\|template` — **los proveedores reales lanzan `NotImplementedError` explícito** (`_RealProviderBase.densify`); solo el detector de disponibilidad de clave está completo. En la práctica siempre corre `TemplateCaseProvider`, con o sin claves configuradas |

## Cómo activar los modelos reales (env-swappable)

El diseño (ADR-003, ADR-005, ADR-006) especifica BioBERT/DeBERTa/LLM/Whisper como
componentes reales de fase 2. Todos los adaptadores existen y están probados; lo que
cambia según el servicio es **cuánto de la ruta real está completa**:

| Servicio | Env var | Real cuando… | Estado del código real |
|---|---|---|---|
| tutor-svc | `EMBEDDINGS_BACKEND=hf` | `sentence-transformers` instalado | ✅ completo (BioBERT) |
| tutor-svc | `VECTOR_BACKEND=pgvector` | PostgreSQL con extensión `vector` | ✅ completo y validado en vivo (verify-3) |
| tutor-svc | `NLI_BACKEND=hf` | `transformers` instalado | ✅ completo (DeBERTa-v3-MNLI) |
| tutor-svc | `LLM_PROVIDER=openai\|anthropic\|google` + `*_API_KEY` | SDK + clave presentes | ✅ completo, streaming real |
| ai-gen-svc | `LLM_PROVIDER=openai\|anthropic\|google` + `*_API_KEY` | — | ❌ `NotImplementedError` — requiere completar `_RealProviderBase.densify` antes de poder activarse |
| virtual-patient-svc | `STT_BACKEND`/`TTS_BACKEND` | — | ❌ no existen backends reales (Whisper/ElevenLabs), solo `Fallback*` |
| nli-svc | `OPENAI_API_KEY` | — | ❌ declarada pero no conectada al parser |
| notification-svc | `SMTP_*` | — | ❌ dispatch real comentado, solo persiste en BD |
| content-svc / media-svc | `STORAGE_BACKEND=s3\|gcs` | — | ❌ sin implementación, solo `local` |

Ver [`pending.md`](pending.md) para el backlog priorizado de estos huecos.
