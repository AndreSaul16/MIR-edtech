# Arquitectura — MIR EdTech

> Diagramas de la arquitectura **real implementada** (verify-3), no del diseño aspiracional
> de `sdd-design.md` §1.1 (que incluye servicios que no llegaron a separarse, como
> `cat-svc`/`dkt-svc`/`fatigue-svc` — su lógica vive en `algorithm-svc` y `wearables-svc`).
> Para el detalle servicio a servicio ver [`services.md`](services.md).

## 1. Vista de contenedores

```mermaid
graph TB
    subgraph Cliente
        WEB[Next.js 15 PWA<br/>React 19 + Tailwind 4<br/>Service Worker + IndexedDB]
    end

    subgraph BFF["apps/web — BFF Next.js"]
        BFFAUTH["/api/auth/* — cookies HttpOnly"]
        BFFPROXY["/api/proxy/[...path] — passthrough SSE"]
    end

    GW[gateway :8000<br/>proxy inverso httpx streaming]

    subgraph Core["Servicios core (validados en vivo)"]
        AUTH[auth-svc :8001]
        SESSION[session-svc :8002]
        ALGO[algorithm-svc :8004<br/>FSRS-5 + BKT + IRT 4PL]
        QBANK[question-bank-svc :8005]
        PROGRESS[progress-svc :8007]
        GAME[gamification-svc :8009]
        STUDY[study-svc :8015]
        TUTOR[tutor-svc :8016<br/>RAG + NLI + LLM]
        ANATOMY[anatomy-svc :8023]
        AIGEN[ai-gen-svc :8024<br/>CoD + CoVe]
    end

    subgraph Rest["Resto de servicios (validados por tests)"]
        NLI[nli-svc :8003]
        CONTENT[content-svc :8006]
        WEAR[wearables-svc :8008]
        NOTIF[notification-svc :8010]
        ANALYTICS[analytics-svc :8011]
        VPATIENT[virtual-patient-svc :8012]
        WEBXR[webxr-svc :8013]
        BILLING[billing-svc :8014]
        SEARCH[search-svc :8017]
        MEDIA[media-svc :8018]
        SOCIAL[social-svc :8019]
        RECO[recommendation-svc :8020]
        PATH[path-svc :8021]
        CALIB[calibration-svc :8022]
    end

    subgraph Datos
        PG[(PostgreSQL 16<br/>+ TimescaleDB + pgvector)]
        MONGO[(MongoDB 7<br/>rs0)]
        REDIS[(Redis 7)]
    end

    WEB --> BFFAUTH & BFFPROXY
    BFFPROXY -->|SSE passthrough| GW
    GW --> AUTH & SESSION & ALGO & QBANK & PROGRESS & GAME & STUDY & TUTOR & ANATOMY & AIGEN
    GW --> NLI & CONTENT & WEAR & NOTIF & ANALYTICS & VPATIENT & WEBXR & BILLING & SEARCH & MEDIA & SOCIAL & RECO & PATH & CALIB

    STUDY -->|httpx POST /algorithm/submit| ALGO
    RECO -->|httpx GET /algorithm/gaps| ALGO
    STUDY --> REDIS
    SESSION --> MONGO
    SESSION -->|outbox relay| REDIS
    TUTOR --> PG
    AUTH & QBANK & PROGRESS & GAME & ANALYTICS & BILLING & SOCIAL & RECO & PATH & CALIB & ANATOMY & AIGEN & VPATIENT & SEARCH & MEDIA & NOTIF --> PG
```

Notas de fidelidad con el código real:

- **No hay malla de llamadas HTTP entre microservicios.** Solo `study-svc→algorithm-svc` y
  `recommendation-svc→algorithm-svc` (ambos vía `httpx`, con degradación agraciada si el
  destino no responde). El resto de servicios son islas CRUD detrás del gateway.
- `algorithm-svc` es **stateless**: no persiste nada, recibe estado y devuelve el estado
  siguiente (FSRS/IRT/BKT); quien lo llama persiste el resultado.
- La comunicación asíncrona real es Redis pub/sub (`study.answer_recorded`,
  `session.answer_recorded` vía outbox) — no colas de trabajo ni workers (los workers del
  diseño §1.1 como `calibration-worker`, `dkt-retrain-worker`, `ai-gen-worker` no existen
  como procesos separados; donde aplica, el cron nocturno de `calibration-svc` es un stub).

## 2. Flujo de datos del examen (validado en vivo — `smoke-e2e.sh`)

```mermaid
sequenceDiagram
    participant U as Usuario
    participant GW as gateway
    participant AUTH as auth-svc
    participant STUDY as study-svc
    participant ALGO as algorithm-svc
    participant PROG as progress-svc
    participant GAME as gamification-svc
    participant PG as PostgreSQL

    U->>GW: POST /api/v1/auth/register
    GW->>AUTH: proxy
    AUTH->>PG: INSERT users
    AUTH-->>U: {id, ...}

    U->>GW: POST /api/v1/auth/login
    GW->>AUTH: proxy
    AUTH-->>U: JWT RS256 (676 chars)

    U->>GW: POST /api/v1/study/exam/create
    GW->>STUDY: proxy
    STUDY->>PG: INSERT exam + questions
    STUDY-->>U: {exam_id, questions[0].id}

    U->>GW: POST /api/v1/study/exam/{id}/submit-answer
    GW->>STUDY: proxy
    STUDY->>ALGO: POST /api/v1/algorithm/submit (httpx)
    ALGO-->>STUDY: {stability: 15.6911, next_review, rating}
    STUDY->>PG: UPDATE respuesta + estado FSRS
    STUDY->>STUDY: Redis publish study.answer_recorded
    STUDY-->>U: {algorithm_available: true, stability, next_review}

    Note over PROG,GAME: Servicios independientes — no encadenados por el gateway en esta pasada;<br/>se consultan por separado tras el evento.
    U->>GW: GET /api/v1/progress/progress/{user_id}
    GW->>PROG: proxy
    PROG-->>U: progreso actualizado

    U->>GW: POST /api/v1/gamification/award-xp
    GW->>GAME: proxy
    GAME-->>U: {xp: 20, level: 1}
```

## 3. Pipeline RAG del tutor (tutor-svc)

```mermaid
graph LR
    Q[Pregunta del usuario] --> INTENT[Intent + query rewrite]
    INTENT --> BM25[Retrieval BM25<br/>Python puro]
    INTENT --> VEC[Retrieval vectorial]
    VEC -->|VECTOR_BACKEND=pgvector| PGV[(pgvector HNSW<br/>coseno &lt;=&gt;)]
    VEC -->|VECTOR_BACKEND=memory| MEM[Coseno en memoria]
    BM25 --> RRF[Fusión RRF]
    PGV --> RRF
    MEM --> RRF
    RRF --> GEN[Generación LLM<br/>streaming SSE]
    GEN -->|LLM_PROVIDER=openai/anthropic/google + API key| REAL[Proveedor real]
    GEN -->|sin API key| ECHO[EchoTemplateProvider<br/>extractivo, cita chunks]
    REAL --> NLI[Verificación NLI]
    ECHO --> NLI
    NLI -->|NLI_BACKEND=hf| DEBERTA[DeBERTa-v3-MNLI real]
    NLI -->|NLI_BACKEND=heuristic| HEUR[Cobertura léxica determinista]
    DEBERTA --> SCORE{entailment ≥ 0.7?}
    HEUR --> SCORE
    SCORE -->|sí| RESP[Respuesta + citas al usuario]
    SCORE -->|no| RETRY[Reintento con más contexto]
    RETRY --> RESP
```

La capa de embeddings sigue el mismo patrón (`EMBEDDINGS_BACKEND=hash` por defecto,
`hf` activa BioBERT real vía `sentence-transformers`). Validado en vivo (verify-3): ingest
de un documento → `rag_embeddings` en pgvector → una query SSE recupera ese chunk como
cita top por similitud coseno real.

## 4. Outbox pattern (session-svc, ADR-012)

```mermaid
sequenceDiagram
    participant U as Usuario
    participant SESS as session-svc
    participant MONGO as MongoDB (rs0)
    participant RELAY as OutboxRelay
    participant REDIS as Redis pub/sub
    participant SUB as Suscriptores (gamification/progress)

    U->>SESS: WS message (respuesta en sala colaborativa)
    SESS->>MONGO: Transacción: guarda resultado + evento outbox (misma tx, rs0)
    alt Transacción no disponible (no rs0)
        SESS->>MONGO: Escritura secuencial degradada (resultado, luego evento)
    end
    RELAY->>MONGO: Poll de eventos outbox pendientes
    RELAY->>REDIS: Publish session.answer_recorded (idempotente, con reintentos)
    REDIS-->>SUB: Notifica a quien esté suscrito
    RELAY->>MONGO: Marca evento como entregado
```

Garantiza que un fallo de red entre el guardado de la sesión y la propagación del
evento no pierda datos: el evento vive en la misma transacción Mongo que el resultado,
y el relay reintenta hasta confirmar la entrega a Redis.

## 5. Diagramas de diseño original (referencia, no todos implementados)

Los diagramas de secuencia §8.1–8.7 y el diagrama C4 §1.1 de `sdd-design.md` documentan
la visión completa (incluye LangGraph real, WebRTC de voz, workers dedicados, `cat-svc`/
`dkt-svc` como servicios separados). Se conservan como referencia de intención de diseño;
el estado real de cada pieza está en [`services.md`](services.md) y
[`pending.md`](pending.md).
