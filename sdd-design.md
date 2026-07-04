# SDD Design — MIR EdTech de Frontera
## Documento de Diseño Técnico de Arquitectura

**Fase:** SDD-Design · **Estado:** Draft
**Cobertura:** 152 RFs (Spec v1 + v2 + v3)
**Stack:** Next.js 15 + React 19 + Tailwind 4 + Three.js / Python FastAPI + LangGraph / PostgreSQL + TimescaleDB + MongoDB + Redis + pgvector

---

## 1. Arquitectura de Servicios (Backend Python)

### 1.1 Diagrama C4 — Container

```mermaid
graph TB
    subgraph Cliente["Cliente — PWA"]
        UI[Next.js 15 App<br/>React 19 + Tailwind 4<br/>Three.js + Zustand 5]
        SW[Service Worker<br/>Offline cache + Push]
        IDB[(IndexedDB<br/>Offline queue)]
    end

    subgraph Edge["Edge / CDN"]
        CDN[Cloudflare CDN<br/>Media + modelos 3D]
        BFF[Next.js BFF<br/>Route Handlers<br/>API Gateway]
    end

    subgraph Backend["Backend — Python FastAPI"]
        AUTH[auth-svc]
        STUDY[study-svc<br/>FSRS-5]
        CAT[cat-svc<br/>IRT 4PL]
        DKT[dkt-svc<br/>BKT→DKT]
        CAL[calibration-svc<br/>MMLE nocturno]
        FAT[fatigue-svc]
        SOCIAL[social-svc<br/>grupos, foros]
        SESS[session-svc<br/>WebSocket gateway]
        NOTIF[notification-svc]
        BILL[billing-svc<br/>Stripe]
        SEARCH[search-svc]
        MEDIA[media-svc<br/>upload + CDN]
        CONTENT[content-svc<br/>authoring]
        TUTOR[tutor-svc<br/>RAG + LangGraph]
        AIGEN[ai-gen-svc<br/>CoD + CoVe]
        ANAT[anatomy-svc<br/>modelos 3D]
        ANALYTICS[analytics-svc]
        GAME[gamification-svc]
        RECO[recommendation-svc]
        PATH[path-svc]
    end

    subgraph Workers["Workers asíncronos"]
        WCAL[calibration-worker]
        WDKT[dkt-retrain-worker]
        WFSRS[fsrs-optimize-worker]
        WAIGEN[ai-gen-worker]
        WPDF[pdf-export-worker]
        WEMAIL[email-sender]
        WPUSH[push-sender]
        WSNAP[snapshot-worker]
    end

    subgraph Datos["Capa de Datos"]
        PG[(PostgreSQL 16<br/>+ TimescaleDB)]
        MONGO[(MongoDB<br/>sesiones RT)]
        REDIS[(Redis 7<br/>cache + colas)]
        VDB[(pgvector<br/>RAG embeddings)]
    end

    subgraph External["Servicios externos"]
        LLM[LLM API<br/>GPT-4 / Claude / MedLM]
        STRIPE[Stripe API]
        OAUTH[Google / Apple OAuth]
        SMTP[SMTP / SendGrid]
        NLI[NLI Model<br/>DeBERTa-v3]
    end

    UI --> BFF
    SW --> IDB
    UI -->|WebSocket| SESS
    UI -->|SSE| TUTOR
    CDN --> UI

    BFF --> AUTH & STUDY & CAT & DKT & FAT & SOCIAL & NOTIF & BILL & SEARCH & MEDIA & CONTENT & TUTOR & AIGEN & ANAT & ANALYTICS & GAME & RECO & PATH
    SESS --> MONGO
    AUTH --> OAUTH
    AUTH --> PG
    STUDY --> PG & REDIS
    CAT --> PG & REDIS
    DKT --> PG
    CAL --> PG & REDIS
    FAT --> PG
    SOCIAL --> PG
    NOTIF --> PG & SMTP
    BILL --> PG & STRIPE
    SEARCH --> PG
    MEDIA --> CDN
    CONTENT --> PG
    TUTOR --> VDB & PG & LLM & NLI
    AIGEN --> PG & LLM & REDIS
    ANAT --> PG & CDN
    ANALYTICS --> PG
    GAME --> PG
    RECO --> PG & REDIS
    PATH --> PG

    REDIS --> WCAL & WDKT & WFSRS & WAIGEN & WPDF & WEMAIL & WPUSH & WSNAP
    WCAL --> PG
    WDKT --> PG
    WFSRS --> PG
    WAIGEN --> PG & LLM
    WSNAP --> PG
```

### 1.2 Servicios — Responsabilidades detalladas

#### auth-svc
- **Responsabilidad:** Registro, login, JWT, OAuth (Google/Apple), MFA TOTP, magic link, reset password, verificación email, gestión de sesiones/dispositivos, delete account GDPR.
- **Endpoints:** POST /auth/register, POST /auth/login, POST /auth/refresh, POST /auth/oauth/{provider}, POST /auth/magic-link, POST /auth/password/reset, POST /auth/email/verify, POST /auth/mfa/setup, POST /auth/mfa/verify, GET /me/sessions, DELETE /me/sessions/{id}, DELETE /me/account
- **Dependencias:** PostgreSQL (users, auth_tokens, user_sessions), OAuth providers
- **Jobs asíncronos:** Email de welcome, email de reset (vía email-sender)

#### study-svc
- **Responsabilidad:** Plan diario (GET /today), registro de repasos FSRS (POST /review), programación de siguiente repaso, re-optimización de parámetros FSRS.
- **Endpoints:** GET /today, POST /review
- **Dependencias:** PostgreSQL (cards, review_logs, items), Redis (cache del plan diario), fatigue-svc (modular load por fatiga), dkt-svc (entrelazar ítems débiles)
- **Jobs asíncronos:** fsrs-optimize-worker (re-optimizar w[0..18] con ≥1000 logs)

#### cat-svc
- **Responsabilidad:** Simulacros adaptativos CAT/IRT 4PL. Estimación θ (EAP), selección de ítem (Maximum Fisher Information + randomesque-5), criterio de parada (SE ≤ 0.30 o 40 ítems), content balancing.
- **Endpoints:** POST /simulacro/start, POST /simulacro/{id}/answer, GET /simulacro/{id}/result
- **Dependencias:** PostgreSQL (simulacros, responses, items), Redis (cache ítems calibrados)
- **Jobs asíncronos:** Ninguno (cálculo en tiempo real)

#### dkt-svc
- **Responsabilidad:** Knowledge tracing por concepto. v1: BKT (actualización bayesiana). Mapa de conocimiento. Migración a DKT neuronal con ≥50k secuencias.
- **Endpoints:** GET /knowledge-map
- **Dependencias:** PostgreSQL (knowledge_states, responses)
- **Jobs asíncronos:** dkt-retrain-worker (reentreno nocturno cuando ≥50k secuencias, shadow-mode)

#### calibration-svc
- **Responsabilidad:** Auto-calibración IRT de ítems. Job nocturno MMLE/EM que re-estima (a,b,c,d) con datos de respuesta reales. Promoción de estados (uncalibrated→provisional→calibrated). Drift detection (|Δb|>1.0 → needs_review).
- **Endpoints:** Ninguno (solo jobs)
- **Dependencias:** PostgreSQL (items, item_calibration_history, responses)
- **Jobs asíncronos:** calibration-worker (batch nocturno, 02:00 UTC)

#### fatigue-svc
- **Responsabilidad:** Detección de fatiga heurística pasiva. Computa semáforo green/amber/red a partir de telemetría (cadencia, errores en maduras, horario, minutos consecutivos).
- **Endpoints:** GET /fatigue/status, POST /fatigue/signal
- **Dependencias:** PostgreSQL (fatigue_signals, responses, cards), TimescaleDB (hypertable)

#### social-svc
- **Responsabilidad:** Grupos de estudio, membresías, metas grupales, chat de grupo, foros (hilos, respuestas, votos), mentoría médico→opositor.
- **Endpoints:** CRUD /groups, /groups/{id}/join, /groups/{id}/leave, /groups/{id}/feed, /groups/{id}/goals, /groups/{id}/messages, /forum/threads, /forum/threads/{id}/replies, /forum/replies/{id}/vote, /forum/threads/{id}/accept, /mentorships, /mentorships/{id}/sessions
- **Dependencias:** PostgreSQL (study_groups, group_memberships, group_goals, group_messages, forum_threads, forum_replies, mentorships)

#### session-svc
- **Responsabilidad:** Sesiones de estudio colaborativas en tiempo real. WebSocket gateway. Presencia. Sincronización de ítems entre participantes. Sesiones de anatomía 3D compartida.
- **Endpoints:** POST /sessions/start, GET /sessions/{id}, POST /sessions/{id}/answer, WebSocket /ws/sessions/{id}, WebSocket /ws/anatomy/{session_id}
- **Dependencias:** MongoDB (collaborative_sessions, presence), Redis (pub/sub para escalar WebSocket), social-svc (validar membresía de grupo)
- **WebSocket events:** participant_joined, participant_left, item_revealed, item_answered, results_aggregated, chat_message, session_completed, camera_moved, structure_clicked, layer_toggled

#### notification-svc
- **Responsabilidad:** Notificaciones push (Web Push API), email transaccional, in-app. Notificaciones inteligentes que respetan fatiga y zona horaria. Preferencias por tipo y canal.
- **Endpoints:** GET /notifications, POST /notifications/{id}/read, POST /notifications/read-all, POST /notifications/push/subscribe, DELETE /notifications/push/{id}, GET /notifications/preferences, PATCH /notifications/preferences
- **Dependencias:** PostgreSQL (notifications, notification_preferences, push_subscriptions), fatigue-svc (no enviar push si fatiga=red)
- **Jobs asíncronos:** push-sender, email-sender, weekly-summary generator

#### billing-svc
- **Responsabilidad:** Suscripciones freemium (free/premium/pro), integración Stripe, webhooks, facturas, códigos promocionales, becas.
- **Endpoints:** POST /billing/subscribe, POST /billing/portal, GET /billing/subscription, GET /billing/history, POST /billing/scholarship/apply, POST /webhooks/stripe
- **Dependencias:** PostgreSQL (subscriptions, payments, promo_codes, scholarships), Stripe API

#### search-svc
- **Responsabilidad:** Full-text search sobre items (tsvector + ts_rank), foros. Filtros (especialidad, dificultad, fuente, media). Autocomplete. Browse por especialidad.
- **Endpoints:** GET /search, GET /search/suggest, GET /browse/specialties, GET /me/continue
- **Dependencias:** PostgreSQL (items.search_vector GIN index, forum_threads)

#### media-svc
- **Responsabilidad:** Upload de media (imágenes, audio, video) vía presigned URLs. Procesamiento a WebP/AVIF. CDN delivery. Anotaciones sobre imágenes.
- **Endpoints:** POST /media/upload, POST /media/{id}/confirm, GET /items/{id}/media, DELETE /media/{id}
- **Dependencias:** CDN (Cloudflare R2/AWS S3), PostgreSQL (media_assets)

#### content-svc
- **Responsabilidad:** Authoring de contenido. Rich text editor backend, plantillas MIR, bulk import (JSON/CSV/PDF), workflow de revisión (draft→pending_review→validated), versionado, comentarios de revisión.
- **Endpoints:** POST /items/create, POST /items/bulk-import, GET /import-jobs/{id}, GET /items/{id}/versions, POST /items/{id}/review-comment, POST /items/{id}/validate
- **Dependencias:** PostgreSQL (items, item_versions, item_review_comments, import_jobs)

#### tutor-svc
- **Responsabilidad:** Tutor IA conversacional. Orquestación LangGraph multi-agente (Intent→Rewrite→RAG→Generate→NLI→Follow-up). Streaming SSE. Contexto DKT. Historial persistido. Rate limiting.
- **Endpoints:** POST /tutor/conversations, GET /tutor/conversations, GET /tutor/conversations/{id}/messages, POST /tutor/conversations/{id}/messages (SSE), POST /tutor/messages/{id}/feedback, GET /tutor/suggestions
- **Dependencias:** PostgreSQL (tutor_conversations, tutor_messages, tutor_feedback_log), pgvector (rag_chunks), RAGFlow, LLM API, NLI model (DeBERTa), dkt-svc (contexto p_mastery)

#### ai-gen-svc
- **Responsabilidad:** Generación IA de casos clínicos (CoD + CoVe), documentos personalizados (resúmenes, study sheets, mapas conceptuales). Validación médica obligatoria antes de publicar.
- **Endpoints:** POST /ai/generate-case, GET /ai/generation-jobs/{id}, POST /ai/generate-batch, POST /documents/generate, GET /documents, GET /documents/{id}, POST /documents/{id}/export-pdf, POST /documents/{id}/share
- **Dependencias:** PostgreSQL (ai_generation_jobs, generated_documents, items), LLM API, tutor-svc (RAG para explicaciones), dkt-svc (gaps para personalización)
- **Jobs asíncronos:** ai-gen-worker (CoD passes, CoVe verification, NLI check), pdf-export-worker

#### anatomy-svc
- **Responsabilidad:** Modelos 3D anatómicos (glTF/GLB), estructuras anatómicas, anotaciones de médicos, vistas guardadas por usuarios. Integración con DKT (p_mastery por estructura).
- **Endpoints:** GET /anatomy/models, GET /anatomy/models/{id}, GET /anatomy/models/{id}/structures/{structure_id}, POST /anatomy/models/{id}/views, GET /me/anatomy-views
- **Dependencias:** PostgreSQL (anatomy_models, anatomy_structures, anatomy_annotations, user_anatomy_views), CDN (modelos 3D), dkt-svc (p_mastery por concept_tags)

#### analytics-svc
- **Responsabilidad:** Dashboard de progreso, heatmap de actividad, tendencia p_mastery, θ history, predicción nota MIR, reporte semanal, export CSV/PDF. Evolution snapshots (auto-comparación).
- **Endpoints:** GET /analytics/dashboard, GET /analytics/export, GET /analytics/weekly-report, GET /me/evolution
- **Dependencias:** PostgreSQL (responses, review_logs, knowledge_states, simulacros, user_evolution_snapshots), TimescaleDB
- **Jobs asíncronos:** snapshot-worker (diario, guarda snapshot de evolución), weekly-report generator

#### gamification-svc
- **Responsabilidad:** XP, niveles, badges, streaks (con freeze), récords personales, kudos, perfil social opt-in. Auto-comparación como motor. Leagues colaborativas (no tóxicas).
- **Endpoints:** GET /me/badges, GET /me/streak, POST /users/{id}/kudos, GET /users/{id}/profile, PATCH /me/profile
- **Dependencias:** PostgreSQL (user_xp, xp_log, user_badges, badges, user_streaks, user_records, user_kudos, user_profiles)

#### recommendation-svc
- **Responsabilidad:** Recomendación híbrida: content-based (concept_tags, specialty) + collaborative filtering + DKT gaps. "Qué estudiar después", items relacionados, paths personalizados.
- **Endpoints:** GET /recommendations/next, GET /items/{id}/related
- **Dependencias:** PostgreSQL (responses, items, knowledge_states), Redis (cache recomendaciones), dkt-svc

#### path-svc
- **Responsabilidad:** Learning paths por especialidad, módulos con prerrequisitos, progreso de usuario, study plan semanal/mensual generado por DKT+FSRS.
- **Endpoints:** GET /paths, GET /paths/{id}, POST /paths/{id}/enroll, GET /me/paths, GET /me/study-plan
- **Dependencias:** PostgreSQL (learning_paths, learning_path_modules, learning_path_items, user_path_progress), dkt-svc, study-svc

---

## 2. Arquitectura LangGraph (Tutor IA)

### 2.1 Diagrama de flujo multi-agente

```mermaid
graph LR
    Q[Pregunta usuario] --> IC[Intent Classifier<br/>¿médica? ¿contexto DKT?]
    IC -->|no médica| REJ[Rechazo graceful<br/>Soy tutor MIR]
    IC -->|médica| QR[Query Rewriter<br/>Reformula con contexto<br/>conversación + p_mastery]
    QR --> RR[RAG Retriever<br/>RAGFlow: BM25 + vector<br/>BioBERT + RRF fusion]
    RR --> RG[Response Generator<br/>LLM genera respuesta<br/>+ cita fuentes]
    RG --> NV[NLI Verifier<br/>DeBERTa: ¿respuesta<br/>sustentada por fuentes?]
    NV -->|no verificado| RG2[Retry con más contexto<br/>o No sé]
    NV -->|verificado| FG[Follow-up Generator<br/>2-3 preguntas basadas<br/>en gaps DKT]
    RG2 --> FG
    FG --> OUT[Respuesta + citas<br/>+ follow-ups<br/>→ SSE stream]
```

### 2.2 Configuración de nodos LangGraph

```python
from langgraph.graph import StateGraph, END

# Estado del grafo
class TutorState(TypedDict):
    user_message: str
    conversation_history: list[dict]
    p_mastery_context: dict       # {specialty: p_mastery}
    is_medical: bool
    rewritten_query: str
    retrieved_chunks: list[dict]
    generated_response: str
    citations: list[dict]
    nli_verified: bool
    follow_ups: list[str]

graph = StateGraph(TutorState)

# Nodos
graph.add_node("intent_classifier", classify_intent)
graph.add_node("query_rewriter", rewrite_query)
graph.add_node("rag_retriever", retrieve_rag)
graph.add_node("response_generator", generate_response)
graph.add_node("nli_verifier", verify_nli)
graph.add_node("followup_generator", generate_followups)
graph.add_node("reject", reject_non_medical)

# Edges
graph.set_entry_point("intent_classifier")
graph.add_conditional_edges("intent_classifier", lambda s: "reject" if not s["is_medical"] else "query_rewriter")
graph.add_edge("query_rewriter", "rag_retriever")
graph.add_edge("rag_retriever", "response_generator")
graph.add_edge("response_generator", "nli_verifier")
graph.add_conditional_edges("nli_verifier", lambda s: "response_generator" if not s["nli_verified"] and s.get("retry_count", 0) < 2 else "followup_generator")
graph.add_edge("reject", END)
graph.add_edge("followup_generator", END)

app = graph.compile()
```

### 2.3 RAGFlow integration
- **BM25:** búsqueda lexical sobre rag_chunks.content
- **Vector search:** cosine similarity sobre rag_chunks.embedding (BioBERT 768 dims, pgvector)
- **RRF (Reciprocal Rank Fusion):** fusiona rankings BM25 + vector → top-K=10 chunks
- **Filtro:** solo rag_chunks donde rag_sources.source_type IN ('guideline','textbook','society_consensus')

### 2.4 NLI Verification
- **Modelo:** DeBERTa-v3-large-mnli (via HuggingFace inference endpoint o self-hosted)
- **Input:** (premise = chunk fuente, hypothesis = afirmación de la respuesta)
- **Umbral:** si entailment_score < 0.7 → no verificado → retry con más contexto o "no sé"
- **Batch:** verificar cada afirmación clave de la respuesta contra su cita correspondiente

### 2.5 Streaming SSE
- El nodo response_generator streamtea tokens via SSE al cliente
- Cuando completa, envía citations + nli_verified + follow_ups como eventos finales
- Formato: `data: {"type": "chunk", "content": "..."}\n\n`

### 2.6 Multi-proveedor LLM
```python
class LLMProvider(Protocol):
    async def generate(self, messages: list[dict], stream: bool = True) -> AsyncIterator[str]: ...

class OpenAIProvider(LLMProvider): ...   # GPT-4
class AnthropicProvider(LLMProvider): ... # Claude
class GoogleMedLMProvider(LLMProvider): ... # MedLM
```
- Configuración por env var `LLM_PROVIDER=openai|anthropic|google`
- Fallback automático si el proveedor principal falla

---

## 3. Diseño NoSQL — MongoDB (Sesiones tiempo real)

### 3.1 Collection: collaborative_sessions

```javascript
{
  _id: ObjectId,
  type: "group_study" | "study_buddy" | "simulacro_group" | "anatomy_explore",
  group_id: "UUID",
  created_by: "UUID",
  status: "waiting" | "active" | "completed" | "abandoned",
  config: {
    mode: "synchronized" | "async_buddy" | "free_explore",
    item_pool: ["UUID"],
    total_items: 20,
    specialty_filter: "CARD",
    time_per_item_sec: 60,
    // Para anatomy_explore:
    model_id: "UUID",
    initial_camera: { position: [0,0,5], target: [0,0,0], fov: 45 }
  },
  participants: [
    {
      user_id: "UUID",
      display_name: "Lucía",
      avatar_url: null,
      joined_at: ISODate,
      presence: "online" | "away" | "offline",
      current_state: { item_index: 0, answered: false, camera_pos: [0,0,5] }
    }
  ],
  current_item: {
    index: 0,
    item_id: "UUID",
    revealed_at: ISODate,
    deadline_at: ISODate
  },
  results: [
    {
      item_index: 0,
      item_id: "UUID",
      participant_results: [
        { user_id: "UUID", selected_option: "a", is_correct: true, response_time_ms: 4200 }
      ],
      aggregate: { correct_count: 3, total: 5, avg_time_ms: 3800 }
    }
  ],
  chat: [
    { user_id: "UUID", text: "¡Esta es difícil!", ts: ISODate }
  ],
  // Para anatomy_explore:
  shared_state: {
    camera: { position: [0,0,5], target: [0,0,0], fov: 45 },
    visible_layers: ["skeleton", "vascular"],
    highlighted_structure_id: "UUID",
    clipping_plane: null
  },
  started_at: ISODate,
  completed_at: ISODate,
  created_at: ISODate
}

// Indexes
db.collaborative_sessions.createIndex({ group_id: 1, status: 1 })
db.collaborative_sessions.createIndex({ "participants.user_id": 1, status: 1 })
db.collaborative_sessions.createIndex({ created_at: -1 })
// TTL: auto-purge 30 días tras completada
db.collaborative_sessions.createIndex({ completed_at: 1 }, { expireAfterSeconds: 2592000 })
```

### 3.2 Collection: presence

```javascript
{
  _id: ObjectId,
  user_id: "UUID",
  context: "studying" | "in_session" | "browsing" | "anatomy",
  activity: { type: "review" | "simulacro" | "anatomy", item_id: "UUID", model_id: "UUID" },
  group_id: "UUID",
  last_heartbeat: ISODate,
  expires_at: ISODate
}
// TTL: 60s sin heartbeat → offline → auto-delete
db.presence.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 })
db.presence.createIndex({ user_id: 1 }, { unique: true })
```

### 3.3 WebSocket Gateway Architecture

```mermaid
graph TB
    subgraph Clients["Clientes WebSocket"]
        C1[Usuario 1<br/>PWA]
        C2[Usuario 2<br/>PWA]
        C3[Usuario 3<br/>PWA]
    end

    subgraph Gateway["WebSocket Gateway"]
        LB[Load Balancer<br/>Sticky sessions by session_id]
        WS1[WS Node 1<br/>session-svc instance]
        WS2[WS Node 2<br/>session-svc instance]
    end

    subgraph Redis["Redis Pub/Sub"]
        CH1[channel: session:{id}]
        CH2[channel: anatomy:{id}]
    end

    subgraph Mongo["MongoDB"]
        S[(collaborative_sessions)]
        P[(presence)]
    end

    C1 & C2 & C3 --> LB
    LB --> WS1 & WS2
    WS1 & WS2 --> S & P
    WS1 & WS2 -->|publish| CH1 & CH2
    CH1 & CH2 -->|subscribe| WS1 & WS2
```

- **Sticky sessions:** Load balancer enruta por session_id (cookie o query param)
- **Redis Pub/Sub:** cuando un WS node recibe un evento, lo publica en `channel: session:{id}`; todos los nodos suscritos lo retransmiten a sus clientes conectados
- **Presencia:** heartbeat cada 30s → upsert en MongoDB presence con expires_at = now + 60s
- **Escalado:** cada WS node soporta ~10k conexiones concurrentes

---

## 4. Arquitectura Frontend (PWA + 3D)

### 4.1 Estructura de carpetas Next.js 15 App Router

```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   ├── reset-password/page.tsx
│   │   └── oauth/[provider]/page.tsx
│   ├── (main)/
│   │   ├── layout.tsx                    # Shell con nav + notification bell
│   │   ├── today/page.tsx                # Pantalla "Hoy" — plan diario
│   │   ├── study/
│   │   │   ├── review/page.tsx           # Repaso FSRS
│   │   │   └── item/[id]/page.tsx        # Item individual
│   │   ├── simulacro/
│   │   │   ├── start/page.tsx
│   │   │   └── [id]/page.tsx             # Simulacro CAT en curso
│   │   ├── anatomy/
│   │   │   ├── page.tsx                  # Lista de modelos 3D
│   │   │   └── [modelId]/page.tsx        # Visor 3D interactivo
│   │   ├── tutor/
│   │   │   ├── page.tsx                  # Chat tutor IA
│   │   │   └── [conversationId]/page.tsx
│   │   ├── knowledge-map/page.tsx        # Mapa de conocimiento DKT
│   │   ├── groups/
│   │   │   ├── page.tsx                  # Lista grupos
│   │   │   ├── [id]/page.tsx             # Grupo + chat + metas
│   │   │   └── [id]/session/page.tsx     # Sesión colaborativa RT
│   │   ├── forum/
│   │   │   ├── page.tsx                  # Lista hilos
│   │   │   └── thread/[id]/page.tsx      # Hilo + respuestas
│   │   ├── paths/
│   │   │   ├── page.tsx                  # Catálogo paths
│   │   │   └── [id]/page.tsx             # Path detail + progreso
│   │   ├── analytics/
│   │   │   ├── page.tsx                  # Dashboard evolución
│   │   │   └── reports/page.tsx          # Reportes semanales
│   │   ├── documents/
│   │   │   ├── page.tsx                  # Documentos generados
│   │   │   └── [id]/page.tsx             # Documento detail
│   │   ├── search/page.tsx               # Búsqueda
│   │   ├── profile/
│   │   │   ├── page.tsx                  # Mi perfil + settings
│   │   │   └── badges/page.tsx           # Mis badges
│   │   └── billing/
│   │       ├── page.tsx                  # Suscripción actual
│   │       └── history/page.tsx          # Historial pagos
│   ├── onboarding/page.tsx               # Wizard registro + assessment
│   ├── api/                              # Route Handlers (BFF)
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── proxy/[...path]/route.ts      # Proxy al backend FastAPI
│   │   └── webhooks/stripe/route.ts
│   ├── layout.tsx                        # Root layout
│   ├── manifest.ts                       # PWA manifest
│   └── sw.ts                             # Service Worker registration
├── components/
│   ├── ui/                               # Design system base
│   │   ├── Button.tsx, Input.tsx, Card.tsx, Modal.tsx, ...
│   │   └── theme.ts                      # Tailwind 4 tokens
│   ├── study/
│   │   ├── ReviewCard.tsx                # Tarjeta de repaso FSRS
│   │   ├── DailyPlan.tsx                 # Plan diario
│   │   └── FatigueIndicator.tsx          # Semáforo de fatiga
│   ├── simulacro/
│   │   ├── CATSession.tsx                # Simulacro en curso
│   │   └── ResultConfidence.tsx          # Resultado con IC95%
│   ├── anatomy/
│   │   ├── AnatomyViewer.tsx             # Canvas Three.js (R3F)
│   │   ├── ModelLoader.tsx               # Lazy loading glTF
│   │   ├── LayerToggle.tsx               # Toggle capas anatómicas
│   │   ├── StructureTooltip.tsx          # Tooltip al clickar estructura
│   │   └── ClippingPlane.tsx             # Cross-section
│   ├── tutor/
│   │   ├── TutorChat.tsx                 # Chat con streaming SSE
│   │   ├── CitationCard.tsx              # Cita trazable
│   │   └── FollowUpSuggestions.tsx       # Preguntas sugeridas
│   ├── social/
│   │   ├── GroupCard.tsx, GroupChat.tsx, GoalTracker.tsx
│   │   ├── ForumThread.tsx, ForumReply.tsx
│   │   └── MentorshipCard.tsx
│   ├── gamification/
│   │   ├── StreakCounter.tsx, BadgeGrid.tsx, XPBar.tsx
│   │   ├── EvolutionTimeline.tsx         # "Tu viaje MIR"
│   │   └── RecordCelebration.tsx         # Celebración récord personal
│   ├── analytics/
│   │   ├── Dashboard.tsx, Heatmap.tsx, MasteryTrend.tsx
│   │   ├── MIRPrediction.tsx, WeeklyReport.tsx
│   │   └── StudyTimeChart.tsx
│   └── notifications/
│       └── NotificationBell.tsx
├── stores/                               # Zustand 5
│   ├── authStore.ts
│   ├── studyStore.ts                     # Plan diario, cola offline
│   ├── socialStore.ts                    # Grupos, chat, presencia
│   ├── tutorStore.ts                     # Conversaciones, streaming
│   ├── anatomyStore.ts                   # Modelo 3D, cámara, capas
│   ├── gamificationStore.ts              # XP, streak, badges
│   └── notificationStore.ts
├── lib/
│   ├── api/                              # Clientes API tipados (Zod 4)
│   │   ├── client.ts                     # Fetch base con auth
│   │   ├── study.ts, simulacro.ts, tutor.ts, ...
│   ├── offline/
│   │   ├── db.ts                         # IndexedDB schema
│   │   ├── syncQueue.ts                  # Cola de mutaciones offline
│   │   └── conflictResolver.ts           # Resolución idempotente
│   ├── ws/
│   │   ├── client.ts                     # WebSocket client
│   │   └── events.ts                     # Type-safe event handlers
│   ├── sse/
│   │   └── tutorStream.ts                # SSE client para tutor
│   ├── three/
│   │   ├── useAnatomyModel.ts            # Hook: load glTF, LOD
│   │   ├── useRaycaster.ts               # Hook: click en estructuras
│   │   └── performance.ts                # LOD, frustum culling, dispose
│   └── utils/
├── workers/
│   └── sw.ts                             # Service Worker (offline + push)
└── styles/
    └── globals.css                       # Tailwind 4 imports
```

### 4.2 Server vs Client Components

| Componente | Tipo | Razón |
|------------|------|-------|
| `/today` page | **Server** | Renderiza plan diario con RSC, hidrata interactividad |
| ReviewCard | **Client** | Interactivo (flip, rating, animaciones) |
| AnatomyViewer | **Client** | Three.js requiere canvas + WebGL |
| TutorChat | **Client** | Streaming SSE, input, scroll |
| GroupChat | **Client** | WebSocket, input, auto-scroll |
| KnowledgeMap | **Client** | Visualización interactiva |
| Dashboard analytics | **Client** | Charts interactivos |
| BadgeGrid | **Server** | Render estático desde servidor |
| EvolutionTimeline | **Client** | Charts interactivos |
| SearchResults | **Server** | Server-side search + paginación |
| ProfilePage | **Server** | Render estático + hidratar settings |

### 4.3 Stores Zustand 5

```typescript
// studyStore.ts
interface StudyStore {
  dailyPlan: DailyPlan | null
  offlineQueue: ReviewMutation[]      // IndexedDB synced
  isOnline: boolean
  fatigueLevel: 'green' | 'amber' | 'red'
  fetchToday: () => Promise<void>
  submitReview: (mutation: ReviewMutation) => Promise<void>
  syncOffline: () => Promise<void>
}

// tutorStore.ts
interface TutorStore {
  conversations: Conversation[]
  currentConversation: Conversation | null
  streamingMessage: string            // SSE buffer
  isStreaming: boolean
  sendMessage: (content: string) => Promise<void>
}

// anatomyStore.ts
interface AnatomyStore {
  currentModel: AnatomyModel | null
  structures: AnatomyStructure[]
  visibleLayers: string[]
  cameraState: CameraState
  selectedStructure: AnatomyStructure | null
  isCollaborative: boolean
  loadModel: (modelId: string) => Promise<void>
  toggleLayer: (layerId: string) => void
  selectStructure: (structureId: string) => void
}
```

### 4.4 Offline-first

```mermaid
graph LR
    subgraph Online["Online"]
        UI1[UI] -->|POST /review| API1[FastAPI]
        API1 -->|200| DB1[(PostgreSQL)]
    end

    subgraph Offline["Offline"]
        UI2[UI] -->|POST /review| IDB[(IndexedDB<br/>syncQueue)]
        IDB -->|store mutation| Q[Cola offline<br/>+ Idempotency-Key]
    end

    subgraph Sync["Reconnect"]
        Q -->|replay ordered<br/>by client_ts| API2[FastAPI]
        API2 -->|idempotent| DB2[(PostgreSQL)]
        API2 -->|recalc FSRS<br/>server-side| CARDS[cards state]
    end

    Online -->|connection lost| Offline
    Offline -->|connection restored| Sync
    Sync -->|state matches| Online
```

**IndexedDB schema (offline queue):**
```typescript
// db.ts — Dexie.js
db.version(1).stores({
  mutations: '++id, user_id, idempotency_key, client_ts, type, payload, synced',
  cachedItems: 'item_id, updated_at',
  cachedPlan: 'date, plan_json',
  cachedModels: 'model_id, blob'
})
```

**Sync strategy:**
1. Mutaciones (review, response, fatigue_signal) se encolan en IndexedDB con Idempotency-Key
2. Al reconectar, replay ordenado por client_ts
3. Server valida client_ts dentro de ventana razonable (±skew)
4. Estado FSRS (cards) se recalcula server-side reproduciendo logs en orden
5. Conflict resolution: idempotente por diseño — mismo Idempotency-Key = mismo resultado

### 4.5 Three.js Integration

```typescript
// useAnatomyModel.ts — React Three Fiber
import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'

function useAnatomyModel(modelUrl: string, isMobile: boolean) {
  // LOD: cargar versión low-poly en mobile
  const url = isMobile ? modelUrl.replace('.glb', '_lod.glb') : modelUrl
  const { scene } = useGLTF(url, true) // suspense loading

  // Dispose al desmontar
  useMemo(() => () => {
    scene.traverse((child) => {
      if (child.geometry) child.geometry.dispose()
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose())
        else child.material.dispose()
      }
    })
  }, [scene])

  return scene
}

// Raycasting para click en estructuras
function useRaycaster(structures: AnatomyStructure[]) {
  const onPointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    const intersected = structures.find(s =>
      s.mesh_ids.includes(e.object.name)
    )
    if (intersected) selectStructure(intersected.id)
  }, [structures])
  return onPointerDown
}
```

**Optimización mobile:**
- LOD: versión low-poly (50% menos polígonos) para dispositivos con GPU limitada
- Frustum culling: solo renderizar meshes en viewport
- Lazy loading: modelos se cargan al entrar en la página, no antes
- WebGL context loss: recovery automático
- Memory: dispose de geometries y materials al cambiar de modelo

### 4.6 Design System (Tailwind 4)

```css
/* globals.css — Tailwind 4 */
@import "tailwindcss";

@theme {
  --color-primary: #0066ff;
  --color-primary-dark: #0044cc;
  --color-accent: #00d4aa;
  --color-danger: #ff3366;
  --color-fatigue-green: #00cc66;
  --color-fatigue-amber: #ffaa00;
  --color-fatigue-red: #ff3366;
  --color-bg: #0a0a0f;
  --color-surface: #14141f;
  --color-surface-elevated: #1e1e2e;
  --font-display: "Space Grotesk", sans-serif;
  --font-body: "Inter", sans-serif;
  --radius-card: 16px;
  --radius-button: 12px;
}
```

---

## 5. Arquitectura 3D (Anatomía interactiva)

### 5.1 Pipeline de assets 3D

```mermaid
graph LR
    A[Modelo fuente<br/>Blender / Z-Anatomy] -->|export| B[glTF 2.0<br/>.glb binary]
    B -->|optimize| C[Draco compression<br/>+ LOD generation]
    C --> D1[.glb high-poly<br/>~5MB]
    C --> D2[.glb low-poly<br/>~1.5MB]
    D1 & D2 -->|upload| E[CDN<br/>Cloudflare R2]
    E -->|fetch + cache| F1[Desktop client<br/>high-poly]
    E -->|fetch + cache| F2[Mobile client<br/>low-poly]
```

### 5.2 React Three Fiber Component Tree

```tsx
<Canvas>
  <Suspense fallback={<ModelLoader />}>
    <AnatomyScene modelUrl={url} />
  </Suspense>
</Canvas>

function AnatomyScene({ modelUrl }) {
  const scene = useAnatomyModel(modelUrl, isMobile)
  const structures = useStructures(modelId)

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[5,5,5]} intensity={1} />
      <OrbitControls makeDefault enablePan enableZoom />

      {/* Modelo con meshes nombrados por structure */}
      <primitive object={scene} onPointerDown={handleRaycast} />

      {/* Highlight de estructura seleccionada */}
      {selectedStructure && (
        <StructureHighlight meshIds={selectedStructure.mesh_ids} />
      )}

      {/* Clipping plane */}
      {clippingPlane && <ClippingPlane plane={clippingPlane} />}

      {/* Labels anatómicos */}
      <HtmlLabels structures={structures} visible={showLabels} />
    </>
  )
}
```

### 5.3 Sesión anatómica colaborativa

```mermaid
sequenceDiagram
    participant U1 as Usuario 1
    participant WS as WebSocket Gateway
    participant Mongo as MongoDB
    participant U2 as Usuario 2

    U1->>WS: join anatomy session (model_id)
    WS->>Mongo: load collaborative_session
    WS-->>U1: session_state (camera, layers, structures)
    WS->>U2: participant_joined (user: "Lucía")

    U1->>WS: camera_moved {position, target}
    WS->>Mongo: update shared_state.camera
    WS->>U2: camera_moved {position, target}

    U1->>WS: structure_clicked {structure_id}
    WS->>Mongo: update shared_state.highlighted_structure_id
    WS->>U2: structure_clicked {structure_id}

    U2->>WS: layer_toggled {layer_id: "vascular", visible: false}
    WS->>Mongo: update shared_state.visible_layers
    WS->>U1: layer_toggled {layer_id, visible}
```

---

## 6. Infraestructura Cloud

### 6.1 Topología de red

```mermaid
graph TB
    subgraph Users["Usuarios"]
        WEB[PWA Browser<br/>Desktop/Mobile]
    end

    subgraph Edge["Edge Layer"]
        CDN[Cloudflare CDN<br/>Media + glTF + static]
        WAF[WAF + Rate Limiting]
    end

    subgraph App["Application Layer"]
        NEXT[Next.js BFF<br/>Vercel / self-hosted]
        FAST[FastAPI Services<br/>Docker containers]
        WS[WebSocket Gateway<br/>session-svc]
    end

    subgraph Data["Data Layer"]
        PG[(PostgreSQL 16<br/>+ TimescaleDB)]
        MONGO[(MongoDB<br/>Atlas / self-hosted)]
        REDIS[(Redis 7<br/>cache + pub/sub)]
        S3[(Cloudflare R2<br/>media storage)]
    end

    subgraph Workers["Worker Layer"]
        CELERY[Celery workers<br/>calibration, DKT, AI gen,<br/>PDF, email, push, snapshots]
    end

    subgraph External["External"]
        LLM[LLM APIs<br/>OpenAI/Anthropic/Google]
        STRIPE[Stripe]
        OAUTH[Google/Apple OAuth]
        SMTP[SendGrid SMTP]
    end

    WEB -->|HTTPS| WAF
    WAF --> CDN
    WAF --> NEXT
    NEXT -->|REST| FAST
    NEXT -->|WebSocket| WS
    WEB -->|WSS| WS
    FAST --> PG & REDIS
    WS --> MONGO & REDIS
    FAST --> S3
    CELERY --> PG & REDIS & LLM
    FAST --> LLM & STRIPE & OAUTH
    CELERY --> SMTP
```

### 6.2 Caching Redis

| Clave | TTL | Descripción |
|-------|-----|-------------|
| `today:{user_id}` | 5 min | Plan diario cacheado |
| `items:calibrated:{specialty}` | 1h | Pool de ítems calibrados para CAT |
| `knowledge_map:{user_id}` | 10 min | Snapshot del mapa de conocimiento |
| `recommendations:{user_id}` | 30 min | Recomendaciones cacheadas |
| `item:{id}:public` | 1h | Item público cacheado |
| `anatomy:model:{id}` | 24h | Metadatos del modelo 3D |
| `rate_limit:tutor:{user_id}` | 1h | Counter para rate limiting tutor |
| `session:{id}:state` | 60s | Estado de sesión colaborativa (hot) |

### 6.3 Colas y Workers asíncronos

| Worker | Cola | Trigger | Job |
|--------|------|---------|-----|
| calibration-worker | `calibration` | Cron 02:00 UTC | MMLE/EM sobre ítems con ≥30 respuestas nuevas |
| dkt-retrain-worker | `dkt_retrain` | Cron 03:00 UTC semanal | Reentreno DKT neuronal si ≥50k secuencias |
| fsrs-optimize-worker | `fsrs_optimize` | On-demand (≥1000 logs) | Optimizar w[0..18] por usuario |
| ai-gen-worker | `ai_generation` | POST /ai/generate-case | CoD passes + CoVe + NLI + RAG |
| pdf-export-worker | `pdf_export` | POST /documents/{id}/export-pdf | Puppeteer render → PDF → CDN |
| email-sender | `email` | Event-driven | SendGrid: welcome, reset, weekly summary |
| push-sender | `push` | Event-driven | Web Push API: vapid + payload encryption |
| snapshot-worker | `snapshots` | Cron 04:00 UTC diario | Snapshot de evolución por usuario |

### 6.4 Monitoreo y observabilidad
- **Logs:** Structured JSON logging (structlog Python), centralizado en Loki/Datadog
- **Métricas:** Prometheus + Grafana — p95 latencia por endpoint, error rate, queue depth, LLM cost
- **Tracing:** OpenTelemetry — trace distribuida BFF → FastAPI → DB
- **Alerting:** Alertmanager → Slack/PagerDuty — error rate >5%, p95 >500ms, queue backlog >1000

### 6.5 CI/CD
- **Repo:** GitHub Actions
- **Pipeline:** lint → test → build Docker → push registry → deploy
- **Environments:** dev (auto-deploy on push) → staging (PR merge) → production (manual approval)
- **Migrations:** Alembic auto-run on deploy pre-hook
- **Feature flags:** LaunchDarkly / Unleash para rollout gradual

### 6.6 Coste estimado LLM

| Servicio | Uso estimado/día | Coste/día | Coste/mes |
|----------|-------------------|-----------|-----------|
| Tutor IA (chat) | ~500 mensajes × 2000 tokens | ~$3-5 | ~$100-150 |
| Generación casos (CoD+CoVe) | ~50 casos × 5000 tokens | ~$2-3 | ~$60-90 |
| Documentos personalizados | ~200 docs × 1500 tokens | ~$1-2 | ~$30-60 |
| NLI verification | ~700 verificaciones × 500 tokens | ~$0.50 | ~$15 |
| **Total estimado** | | ~$7-10 | ~$200-300 |

> Optimización: caching de respuestas frecuentes, batch NLI, modelo más barato para follow-ups.

---

## 7. Seguridad

### 7.1 Auth flow completo

```mermaid
sequenceDiagram
    participant U as Usuario
    participant BFF as Next.js BFF
    participant AUTH as auth-svc
    participant OAUTH as Google/Apple
    participant DB as PostgreSQL

    Note over U,DB: Login con email/password
    U->>BFF: POST /auth/login {email, password}
    BFF->>AUTH: Forward
    AUTH->>DB: Verify argon2id hash
    AUTH-->>BFF: {access_token (15min), refresh_token (30d, httpOnly)}
    BFF-->>U: Set cookies + redirect

    Note over U,DB: Login con OAuth
    U->>BFF: GET /auth/oauth/google
    BFF->>OAUTH: Redirect to Google consent
    OAUTH-->>BFF: {id_token, code}
    BFF->>AUTH: POST /auth/oauth/google {id_token}
    AUTH->>OAUTH: Verify id_token
    AUTH->>DB: Find or create user
    AUTH-->>BFF: {access_token, refresh_token}

    Note over U,DB: MFA TOTP
    U->>BFF: POST /auth/mfa/setup
    BFF->>AUTH: Forward
    AUTH->>U: {qr_code_uri, backup_codes}
    U->>BFF: POST /auth/mfa/verify {code}
    AUTH->>DB: Store mfa_secret (encrypted)
```

### 7.2 GDPR compliance
- **Datos de salud (categoría especial):** consentimiento explícito (consent_gdpr_at), cifrado en reposo (pgcrypto columnas sensibles: fatigue_signals, knowledge_states, responses metadata)
- **Minimización:** solo se recolecta lo necesario para el servicio
- **Portabilidad:** GET /analytics/export → CSV/PDF con todos los datos del usuario
- **Derecho al olvido:** DELETE /me/account → soft-delete + purga programada (30 días)
- **Residencia UE:** PostgreSQL, Redis, MongoDB en región EU (Frankfurt/Ireland)
- **Telemetría de fatiga:** anonimizable para analítica agregada, opt-in

### 7.3 Rate limiting

| Endpoint | Límite | Razón |
|----------|--------|-------|
| POST /auth/login | 5/min por IP | Anti brute-force |
| POST /tutor/conversations/{id}/messages | 20/hora por usuario | Coste LLM |
| POST /ai/generate-case | 10/día por usuario (free), 50/día (premium) | Coste LLM |
| POST /documents/generate | 10/día por usuario | Coste LLM |
| POST /forum/threads | 10/día por usuario | Anti-spam |
| GET /search | 60/min por usuario | Performance |
| WebSocket messages | 30/min por sesión | Anti-spam chat |

### 7.4 NLI como barrera clínica
- Toda respuesta del tutor IA pasa por NLI verification antes de enviarse al usuario
- Si NLI score < 0.7 → retry con más contexto (max 2 retries) o "No tengo información suficiente"
- Log de respuestas no verificadas para auditoría y mejora del RAG
- **Validación médica obligatoria** para todo contenido IA-generado (casos clínicos, documentos): status=draft → pending_review → validated (nunca auto-publicado)

---

## 8. Diagramas de Secuencia (Mermaid)

### 8.1 Estudio offline → sync

```mermaid
sequenceDiagram
    participant U as Usuario (offline)
    participant IDB as IndexedDB
    participant SW as Service Worker
    participant API as FastAPI
    participant DB as PostgreSQL

    U->>SW: POST /review (offline)
    SW->>IDB: Enqueue mutation + Idempotency-Key
    IDB-->>SW: Stored
    SW-->>U: 200 (optimistic, local state updated)

    Note over U,DB: ... conexión perdida por 2h ...

    U->>SW: POST /review (offline, más repasos)
    SW->>IDB: Enqueue × N

    Note over U,DB: Conexión restaurada

    SW->>IDB: Get all pending mutations
    IDB-->>SW: [mutation1, mutation2, ...] ordered by client_ts
    SW->>API: POST /review (mutation1, Idempotency-Key)
    API->>DB: Insert review_log (idempotent)
    API->>DB: Recalc card state from logs
    API-->>SW: 200 {state, due}
    SW->>IDB: Mark mutation1 synced
    SW->>API: POST /review (mutation2, ...)
    API-->>SW: 200
    SW->>IDB: Mark all synced
    SW-->>U: Sync complete notification
```

### 8.2 Simulacro CAT completo

```mermaid
sequenceDiagram
    participant U as Usuario
    participant CAT as cat-svc
    participant DB as PostgreSQL

    U->>CAT: POST /simulacro/start {content_quota}
    CAT->>DB: Load calibrated items pool
    CAT->>DB: Create simulacro (θ=0, SE=1)
    CAT->>DB: Select first item (max Fisher info at θ=0)
    CAT-->>U: {simulacro_id, first_item, θ=0, SE=1}

    U->>CAT: POST /answer {item_id, selected_option}
    CAT->>DB: Store response
    CAT->>CAT: Update θ (EAP), compute SE
    CAT->>CAT: Check stop: SE ≤ 0.30? item_count ≥ 40?
    alt Not stopping
        CAT->>DB: Select next item (max info at θ̂, randomesque-5)
        CAT-->>U: {θ, SE, stop=false, next_item}
    else Stop criterion met
        CAT->>DB: Update simulacro (status=completed, θ_final, SE_final)
        CAT-->>U: {θ, SE, stop=true, next_item=null}
    end

    U->>CAT: GET /result
    CAT->>DB: Load simulacro + administered items
    CAT-->>U: {θ, ci95, confidence_band, per_specialty, item_count}
    Note over U: Ve banda de confianza, NO nota cruda
```

### 8.3 Sesión colaborativa tiempo real

```mermaid
sequenceDiagram
    participant A as Admin (grupo)
    participant WS as WebSocket Gateway
    participant Mongo as MongoDB
    participant B as Miembro 2
    participant C as Miembro 3

    A->>WS: POST /sessions/start {group_id, type: group_study}
    WS->>Mongo: Create collaborative_session
    WS-->>A: {session_id, ws_url}
    A->>WS: WS connect /ws/sessions/{id}

    B->>WS: WS connect /ws/sessions/{id}
    WS->>Mongo: Add participant
    WS-->>A: participant_joined {user: "B"}
    WS-->>B: session_state {current_item, participants}

    C->>WS: WS connect
    WS-->>A,B: participant_joined {user: "C"}

    A->>WS: start session
    WS->>Mongo: Set status=active, select first item
    WS-->>A,B,C: item_revealed {item_id, index: 0, deadline}

    A->>WS: answer {item_id, selected: "b"}
    WS->>Mongo: Store result
    WS-->>B,C: item_answered {user: "A"} (no reveal answer)

    B->>WS: answer {item_id, selected: "a"}
    C->>WS: answer {item_id, selected: "b"}

    WS->>Mongo: All answered → aggregate
    WS-->>A,B,C: results_aggregated {correct: 2, total: 3, avg_time: 4200ms}
    WS-->>A,B,C: item_revealed {next_item, index: 1}

    Note over A,C: Repite hasta total_items o admin stop

    A->>WS: end session
    WS->>Mongo: Set status=completed
    WS-->>A,B,C: session_completed {final_aggregate}
```

### 8.4 Tutor IA (RAG + LangGraph + NLI)

```mermaid
sequenceDiagram
    participant U as Usuario
    participant TUTOR as tutor-svc
    participant LG as LangGraph
    participant RAG as RAGFlow
    participant LLM as LLM API
    participant NLI as NLI Model
    participant DB as PostgreSQL

    U->>TUTOR: POST /tutor/conversations/{id}/messages {content}
    TUTOR->>LG: Run graph {message, p_mastery_context}

    LG->>LG: Intent Classifier → is_medical=true
    LG->>LG: Query Rewriter (context + p_mastery)
    LG->>RAG: Retrieve (BM25 + vector + RRF, top-K=10)
    RAG->>DB: Query rag_chunks (pgvector)
    RAG-->>LG: 10 chunks con sources

    LG->>LLM: Generate response (stream) with chunks as context
    LLM-->>LG: Response tokens (streaming)
    LG-->>TUTOR: SSE chunks → U (streaming en tiempo real)

    LG->>NLI: Verify (premise=chunk, hypothesis=response claims)
    NLI-->>LG: {entailment_score: 0.85}

    alt NLI verified (score ≥ 0.7)
        LG->>LLM: Generate follow-ups (based on DKT gaps)
        LLM-->>LG: 3 follow-up suggestions
        LG-->>TUTOR: {citations, nli_verified: true, follow_ups}
        TUTOR->>DB: Store message
        TUTOR-->>U: SSE done {message_id, nli_verified: true}
    else NLI not verified (score < 0.7)
        LG->>RAG: Retrieve more context (retry)
        LG->>LLM: Regenerate with more context
        LG->>NLI: Re-verify
        alt Still not verified
            LG-->>TUTOR: {response: "No tengo info suficiente", nli_verified: false}
            TUTOR-->>U: SSE done {nli_verified: false}
        end
    end
```

### 8.5 Generación caso clínico IA

```mermaid
sequenceDiagram
    participant U as Usuario
    participant AIGEN as ai-gen-svc
    participant DKT as dkt-svc
    participant LLM as LLM API
    participant RAG as RAGFlow
    participant NLI as NLI Model
    participant DB as PostgreSQL
    participant W as ai-gen-worker

    U->>AIGEN: POST /ai/generate-case {specialty?}
    AIGEN->>DKT: GET gaps (p_mastery < 0.5)
    DKT-->>AIGEN: {specialty: "CARD", concept: "farmaco_cardio", p_mastery: 0.30}
    AIGEN->>DB: Create ai_generation_job (status=pending)
    AIGEN->>W: Enqueue job
    AIGEN-->>U: 202 {job_id}

    W->>LLM: CoD Pass 1 — generate basic case
    LLM-->>W: Case draft 1
    W->>LLM: CoD Pass 2 — densify clinical detail
    LLM-->>W: Case draft 2
    W->>LLM: CoD Pass 3 — add nuances, labs
    LLM-->>W: Case draft 3 (final)

    W->>LLM: CoVe — verify clinical consistency
    LLM-->>W: {consistent: true, issues: []}

    W->>LLM: Generate options + distractors
    LLM-->>W: 5 options with 1 correct

    W->>RAG: Retrieve source for explanation
    RAG-->>W: Source chunk (NICE guideline)

    W->>LLM: Generate explanation with citation
    LLM-->>W: Explanation text

    W->>NLI: Verify explanation vs source
    NLI-->>W: {entailment_score: 0.88} ✓

    W->>DB: Create item (status=draft, ai_generated=true)
    W->>DB: Update job (status=review, result_item_ids=[...])
    W-->>U: Job completed (polling or push notification)

    Note over U,DB: Item entra a cola de revisión médica
    Note over U,DB: Médico valida → status=validated → entra al banco
```

### 8.6 Anatomía 3D colaborativa

```mermaid
sequenceDiagram
    participant A as Usuario 1
    participant WS as WebSocket Gateway
    participant ANAT as anatomy-svc
    participant DB as PostgreSQL
    participant CDN as CDN
    participant B as Usuario 2

    A->>ANAT: GET /anatomy/models/{corazon_id}
    ANAT->>DB: Load model + structures
    ANAT-->>A: {model_url, structures, layers}

    A->>CDN: Fetch corazon.glb (lazy)
    CDN-->>A: glTF binary (~5MB)
    A->>A: Render Three.js scene

    A->>A: Click válvula mitral (raycast)
    A->>ANAT: GET /structures/{structure_id}
    ANAT->>DB: Load structure + related items + p_mastery
    ANAT-->>A: {name, description, related_items, p_mastery: 0.42}

    Note over A,B: Sesión colaborativa

    A->>WS: WS connect /ws/anatomy/{session_id}
    B->>WS: WS connect
    WS-->>B: session_state {camera, layers, model_id}

    A->>WS: camera_moved {position, target}
    WS->>WS: Update shared_state
    WS-->>B: camera_moved {position, target}
    B->>B: Update camera (smooth interpolation)

    A->>WS: structure_clicked {structure_id: "valvula_mitral"}
    WS-->>B: structure_clicked {structure_id}
    B->>B: Highlight válvula mitral in 3D

    A->>WS: layer_toggled {layer_id: "vascular", visible: false}
    WS-->>B: layer_toggled
    B->>B: Hide vascular layer
```

### 8.7 Diagrama de despliegue

```mermaid
graph TB
    subgraph Internet["Internet"]
        USER[Usuarios PWA<br/>Desktop + Mobile]
    end

    subgraph Cloudflare["Cloudflare"]
        CDN[CDN + WAF<br/>Media, glTF, static]
        LB[Load Balancer]
    end

    subgraph Vercel["Vercel / Self-hosted"]
        NEXT[Next.js BFF<br/>2-4 replicas]
    end

    subgraph K8s["Kubernetes Cluster (EU region)"]
        subgraph FastAPI["FastAPI Pods"]
            F1[auth-svc x2]
            F2[study-svc x3]
            F3[cat-svc x2]
            F4[dkt-svc x2]
            F5[social-svc x2]
            F6[tutor-svc x2]
            F7[ai-gen-svc x1]
            F8[anatomy-svc x2]
            F9[otros-svc x4]
        end
        subgraph WSGW["WebSocket Gateway"]
            WS1[session-svc x3<br/>~10k conn/node]
        end
        subgraph Workers["Celery Workers"]
            W1[calibration x1]
            W2[dkt-retrain x1]
            W3[fsrs-optimize x1]
            W4[ai-gen x2]
            W5[pdf-export x1]
            W6[email+push x1]
            W7[snapshot x1]
        end
    end

    subgraph ManagedDB["Managed Databases (EU)"]
        PG[(PostgreSQL 16<br/>+ TimescaleDB<br/>+ pgvector)]
        MONGO[(MongoDB Atlas)]
        REDIS[(Redis 7<br/>ElastiCache)]
    end

    subgraph Storage["Object Storage"]
        R2[(Cloudflare R2<br/>media + glTF)]
    end

    subgraph External["External APIs"]
        LLM[OpenAI / Anthropic / Google]
        STRIPE[Stripe]
        OAUTH[Google / Apple]
        SENDGRID[SendGrid]
    end

    USER -->|HTTPS| CDN
    CDN --> NEXT
    USER -->|WSS| LB
    LB --> WSGW
    NEXT --> FastAPI
    FastAPI --> PG & REDIS
    WSGW --> MONGO & REDIS
    FastAPI --> R2
    Workers --> PG & REDIS & LLM & SENDGRID
    FastAPI --> LLM & STRIPE & OAUTH
```

---

## 9. Architecture Decision Records (ADRs)

### ADR-001: PWA vs Nativo

**Contexto:** Los opositores estudian en múltiples dispositivos (móvil en transporte, laptop en casa). Necesitamos offline-first y notificaciones push. App nativa daría mejor UX pero duplica codebase.

**Decisión:** PWA web-first con Next.js 15. Service Workers para offline, Web Push API para notificaciones, IndexedDB para cola offline. Nativo (React Native/Expo) reservado para Fase 3 si la retención lo justifica.

**Consecuencias:**
- ✅ Un solo codebase, despliegue instantáneo, SEO, offline funcional
- ✅ No requiere App Store review
- ❌ Menos acceso a APIs nativas (background sync limitada en iOS)
- ❌ Distribución menos natural que App Store

### ADR-002: Python FastAPI vs Node.js backend

**Contexto:** Las 6 librerías clave (py-fsrs, pyKT, catsim, RAGFlow, LangGraph, scikit-learn) son del ecosistema Python. Node.js no tiene equivalentes maduros.

**Decisión:** Python FastAPI para el backend algorítmico. Next.js BFF en TypeScript como API gateway que orquesta llamadas al backend Python.

**Consecuencias:**
- ✅ Acceso directo a todas las librerías ML/IA
- ✅ FastAPI: async nativo, Pydantic v2, OpenAPI automático
- ❌ Doble stack (TS frontend + Python backend) — mitigado por BFF con tipos compartidos (OpenAPI → codegen TS)
- ❌ Doble hop (cliente → BFF → FastAPI) — aceptable por separación de responsabilidades

### ADR-003: pgvector vs Vector DB dedicado (Qdrant/Pinecone)

**Contexto:** El RAG médico necesita vector search sobre BioBERT embeddings (768 dims). Opciones: pgvector (extensión PostgreSQL) vs vector DB dedicado.

**Decisión:** pgvector para el MVP. Migrar a Qdrant solo si el volumen de chunks > 1M o la latencia de búsqueda > 200ms.

**Consecuencias:**
- ✅ Un servicio menos que operar
- ✅ Transaccional con datos relacionales (JOIN rag_chunks ↔ rag_sources)
- ❌ ivfflat menos eficiente que HNSW de Qdrant a gran escala
- ❌ Index rebuild más lento

### ADR-004: MongoDB vs PostgreSQL para sesiones tiempo real

**Contexto:** Las sesiones colaborativas necesitan baja latencia de escritura, esquema flexible (estado compartido cambia), y datos semi-efímeros (TTL auto-purge).

**Decisión:** MongoDB para collaborative_sessions y presence. PostgreSQL para todo lo relacional.

**Consecuencias:**
- ✅ Escrituras de baja latencia, esquema flexible, TTL nativo
- ✅ No contamina PostgreSQL con datos efímeros
- ❌ Un servicio más que operar
- ❌ No transaccional con PostgreSQL (consistencia eventual entre DBs)

### ADR-005: LangGraph vs orquestación custom

**Contexto:** El tutor IA necesita un flujo multi-agente (Intent → RAG → Generate → NLI → Follow-up) con branching condicional y retry.

**Decisión:** LangGraph para orquestación. Grafo declarativo con nodos y edges condicionales.

**Consecuencias:**
- ✅ Grafo declarativo, debuggable, visualizable
- ✅ Retry y branching nativos
- ✅ Ecosistema LangChain (tools, memory, tracing)
- ❌ Dependencia de LangChain ecosystem
- ❌ Overhead de abstracción para flujos simples

### ADR-006: NLI como barrera anti-alucinación

**Contexto:** El tutor IA puede alucinar información médica incorrecta. Esto es inaceptable en un contexto médico. ¿Cómo prevenirlo?

**Decisión:** Nodo NLI (DeBERTa-v3-large-mnli) obligatorio en el grafo LangGraph. Toda respuesta debe pasar verificación (entailment_score ≥ 0.7) antes de enviarse al usuario. Si no pasa → retry o "no sé".

**Consecuencias:**
- ✅ Barrera defensiva contra alucinaciones
- ✅ "No sé" es mejor que información incorrecta
- ❌ Latencia adicional (~200ms por verificación)
- ❌ Falsos negativos (respuestas correctas rechazadas) — mitigado con retry + umbral ajustable

### ADR-007: Three.js (React Three Fiber) vs Babylon.js vs WebGL nativo

**Contexto:** La anatomía 3D interactiva necesita renderizado WebGL con raycasting, LOD, clipping planes, y integración con React.

**Decisión:** Three.js vía React Three Fiber (@react-three/fiber + @react-three/drei).

**Consecuencias:**
- ✅ Integración nativa con React (declarativo, hooks)
- ✅ Ecosistema maduro (drei: OrbitControls, Html, useGLTF)
- ✅ Community grande, documentación extensa
- ❌ Three.js no es tan performante como Babylon.js para escenas complejas
- ❌ WebGL nativo daría más control pero demasiado código

### ADR-008: BKT antes que DKT neuronal (cold start)

**Contexto:** DKT neuronal necesita datos históricos para entrenar. En lanzamiento no hay datos. ¿Cómo diagnosticar conocimiento desde día 1?

**Decisión:** v1 usa BKT (Bayesian Knowledge Tracing) por concepto. Migración a DKT neuronal (pyKT) cuando ≥50k secuencias acumuladas, con shadow-mode primero.

**Consecuencias:**
- ✅ Producto útil desde día 1 (BKT funciona con pocos datos)
- ✅ Migración gradual con shadow-mode (compara BKT vs DKT antes de cutover)
- ❌ BKT es menos preciso que DKT neuronal
- ❌ No modela dependencias entre conceptos (DKT sí)

### ADR-009: Auto-calibración MMLE nocturna vs online continua

**Contexto:** Los ítems IRT necesitan calibración con datos de respuesta reales. ¿Batch nocturno o actualización continua tras cada respuesta?

**Decisión:** Batch nocturno (MMLE/EM a las 02:00 UTC). Promoción de estados: uncalibrated → provisional → calibrated.

**Consecuencias:**
- ✅ No añade latencia al path de request
- ✅ MMLE más robusto con batch grande de datos
- ✅ Versionado en item_calibration_history (rollback posible)
- ❌ Ítems nuevos tardan 24h en calibrarse (aceptable)
- ❌ Drift no detectado hasta siguiente batch

### ADR-010: Gamificación auto-comparación vs competitiva

**Contexto:** La gamificación puede motivar o generar ansiedad. El MIR ya es estresante. ¿Competir con otros o con uno mismo?

**Decisión:** Auto-comparación como motor principal ("Tu viaje MIR" — ves tu mejora vs tu yo del pasado). Social positiva complementaria (grupos colaborativos, kudos, desafíos grupales). NO leaderboards crudos ni comparación de notas.

**Consecuencias:**
- ✅ Motivación intrínseca (ver tu progreso) sin toxicidad
- ✅ Reduce ansiedad vs comparación con cohortes
- ✅ Diferenciador vs academias que usan percentiles punitivos
- ❌ Menos viralidad que leaderboards competitivos
- ❌ Algunos usuarios pueden querer comparación social — mitigado con perfil social opt-in (logros, streak, no notas)

### ADR-011: Compresión Draco obligatoria para Assets 3D

**Contexto:** Los modelos glTF de anatomía humana son pesados (millones de polígonos). Cargar esto en una PWA móvil consume RAM excesiva y provoca *context loss* en WebGL, matando la pestaña del navegador.

**Decisión:** Implementar compresión Draco de Google en el pipeline de assets 3D antes de subirlos al CDN, combinada con generación de LOD (Level of Detail). El cliente React Three Fiber decodificará Draco en un Web Worker.

**Consecuencias:**
- ✅ Reducción del tamaño del archivo `.glb` en un 70-85% (ej. de 20MB a 3MB).
- ✅ Menor consumo de ancho de banda y carga casi instantánea.
- ✅ Evita crashes por falta de memoria en iOS/Android.
- ❌ Pequeño overhead de CPU al decodificar en el cliente (mitigado usando Web Workers).

### ADR-012: Patrón Outbox (Transactional Outbox) para consistencia Mongo-Postgres

**Contexto:** Las sesiones colaborativas ocurren en tiempo real en MongoDB, pero el progreso persistente del usuario (XP, Mastery, estadísticas) vive en PostgreSQL. Si actualizamos ambos de forma asíncrona, un fallo de red o del worker dejaría las bases de datos inconsistentes (el usuario acierta en la sesión pero no gana XP).

**Decisión:** Usar el *Transactional Outbox Pattern*. Cuando una sesión colaborativa emite un resultado, el `session-svc` guarda el resultado Y un evento de "progreso_pendiente" en la misma transacción dentro de MongoDB. Un *message relay* (worker) lee esa "bandeja de salida" (outbox) y la empuja a las colas de Redis para que `gamification-svc` y `dkt-svc` actualicen PostgreSQL de forma idempotente.

**Consecuencias:**
- ✅ Garantiza consistencia eventual estricta (cero pérdida de datos de progreso).
- ✅ Desacopla el flujo de tiempo real (Mongo) de la escritura pesada relacional (Postgres).
- ✅ Resiliencia ante caídas de los workers de PostgreSQL.
- ❌ Requiere implementar el worker de relay del outbox.

### ADR-013: Interfaz de Voz Bidireccional (STT/TTS) para Estudio Manos Libres y Pacientes Virtuales

**Contexto:** Los opositores necesitan aprovechar el "tiempo muerto" (transporte, ejercicio). Además, la preparación clínica requiere habilidades de anamnesis que un test no cubre.

**Decisión:** Integrar pipelines de Speech-to-Text (STT, ej. Whisper) y Text-to-Speech (TTS, ej. ElevenLabs o OpenAI TTS) en el `tutor-svc` y `study-svc`. El motor NLI evaluará la equivalencia semántica de las respuestas habladas del usuario contra las respuestas correctas.

**Consecuencias:**
- ✅ Habilita el modo "Manos Libres" (estudio activo sin mirar la pantalla).
- ✅ Permite simulaciones de Pacientes Virtuales Estandarizados (VSP).
- ❌ Aumenta los costes operativos por el uso de APIs de audio.
- ❌ Requiere gestión de estado asíncrona para flujos de audio en tiempo real.

### ADR-014: WebXR para Computación Espacial (Spatial Computing)

**Contexto:** La anatomía 3D en pantalla plana es útil, pero la comprensión espacial real de estructuras complejas (ej. neuroanatomía) mejora drásticamente en entornos inmersivos.

**Decisión:** Habilitar soporte WebXR nativo en la implementación de React Three Fiber (`@react-three/xr`).

**Consecuencias:**
- ✅ Diferenciador radical en el mercado (estudio inmersivo con Meta Quest / Apple Vision Pro directamente desde la PWA).
- ✅ Cero coste adicional de infraestructura (el renderizado ocurre en el cliente).
- ❌ Requiere adaptar la UI (botones, tooltips) para que sean interactuables en el espacio 3D (Spatial UI).

---

## 10. Ultra Mega Frontier Features (IA-First Avanzado)

Para posicionar la plataforma como la solución definitiva y de ciencia ficción, el diseño incorpora 4 vectores de innovación radical:

### 10.1 Biologically-Aware Spaced Repetition (Integración Wearables)
- **Concepto:** El algoritmo de estudio muta según la fisiología real del estudiante.
- **Implementación:** El `fatigue-svc` expone una API de ingesta de datos biométricos (HealthKit / Google Fit / Oura API). Si se detecta sueño deficiente (baja fase REM, HRV baja), el `study-svc` reduce automáticamente el `daily_new_limit` y aumenta la tolerancia a fallos en el cálculo de `stability` del FSRS.
- **Flujo:** Oura Ring → PWA (Web Bluetooth / Health API) → `POST /fatigue/biometrics` → Ajuste dinámico de carga cognitiva.

### 10.2 Pacientes Virtuales Estandarizados (VSP - Voice AI)
- **Concepto:** Simulador clínico conversacional por voz para entrenar razonamiento diagnóstico.
- **Implementación:** El `tutor-svc` orquesta un nuevo agente LangGraph ("VSP Agent"). El agente asume una "persona" (ej. varón de 65 años con dolor torácico). El usuario habla (STT), pide pruebas (el agente genera resultados de lab sintéticos), y da un diagnóstico.
- **Arquitectura:** WebRTC para streaming de audio de baja latencia → STT → LangGraph (VSP Agent) → TTS → WebRTC al cliente.

### 10.3 Modo "Manos Libres" / "Commute Mode" Híbrido
- **Concepto:** Estudio activo sin mirar la pantalla (transporte, gimnasio) o mirando mínimamente.
- **Implementación:** El `study-svc` lee el caso clínico (TTS). El usuario tiene dos vías de input:
  1. **Voz (STT):** Responde en voz alta si está en un entorno privado (ej. coche, casa).
  2. **Texto Rápido (Fallback):** Si está en un tren o biblioteca, puede escribir la respuesta en un input de texto de pantalla completa, sin necesidad de leer el enunciado.
- **Evaluación Semántica:** En ambos casos (texto transcrito o escrito directamente), el modelo NLI (DeBERTa) evalúa si la respuesta abierta implica lógicamente la opción correcta, sin requerir coincidencia exacta.
- **Ejemplo:** Audio: "¿Cuál es el tratamiento de primera línea?". Usuario escribe o dice: "Dale un IECA". NLI verifica que "IECA" equivale a "Enalapril" (la opción correcta de la base de datos).

### 10.4 Spatial Computing (Realidad Mixta / WebXR)
- **Concepto:** Proyección holográfica de modelos anatómicos en la habitación del estudiante.
- **Implementación:** Activación de `<XR>` en el canvas de `@react-three/fiber`. Los modelos glTF se renderizan en el espacio físico del usuario usando passthrough (AR). Los tooltips anatómicos se convierten en paneles flotantes en el espacio 3D.
- **Requisito Técnico:** Dispositivo compatible con WebXR (Quest 3, Vision Pro, móviles con ARCore/ARKit) accediendo a la PWA.

---

## Cobertura de RFs por servicio

| Servicio | RFs cubiertos |
|----------|---------------|
| auth-svc | RF-93 a RF-99 |
| study-svc | RF-01 a RF-05 |
| cat-svc | RF-06 a RF-12 |
| dkt-svc | RF-13 a RF-18 |
| calibration-svc | RF-22, RF-24, RF-25 |
| fatigue-svc | RF-23 |
| social-svc | RF-26 a RF-36 (grupos, foros, mentoría) |
| session-svc | RF-31 a RF-33 (sesiones RT) |
| notification-svc | RF-57 a RF-62 |
| billing-svc | RF-74 a RF-78 |
| search-svc | RF-68 a RF-73 |
| media-svc | RF-49 a RF-56 |
| content-svc | RF-19 a RF-21, RF-100 a RF-106 |
| tutor-svc | RF-119 a RF-131 |
| ai-gen-svc | RF-132 a RF-147 |
| anatomy-svc | RF-107 a RF-118 |
| analytics-svc | RF-79 to RF-85, RF-45 a RF-48 |
| gamification-svc | RF-37 to RF-44 |
| recommendation-svc | RF-90 to RF-92 |
| path-svc | RF-86 to RF-89 |
| onboarding (BFF) | RF-63 to RF-67 |

**Total: 152 RFs cubiertos ✅**
