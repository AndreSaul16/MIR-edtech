# Spec v3 — Capa IA Generativa & Anatomía 3D Interactiva

> Ampliación de Spec v1 (motor algorítmico) y Spec v2 (capa de producto).
> Continúa desde RF-107. Esta spec trae IA **generativa** al producto, no solo predictiva.
> Principio: "IA-first de frontera" significa que la IA crea contenido, no solo lo evalúa.
> **Estado de implementación (archive, 2026-07-04)**: ver `spec-status-matrix.md` — RF-107 a RF-152.

---

## Principio Fundacional

El MVP v1 tiene IA predictiva (FSRS, CAT, DKT, auto-calibración). Pero una app "IA-first de frontera" necesita IA **generativa**: que cree imágenes, casos clínicos, documentos personalizados, y un tutor conversacional. Esta spec cubre esa capa.

### Decisiones de scope

| Feature | En MVP | Fase 2 | Justificación |
|---------|--------|--------|---------------|
| Anatomía 3D interactiva | ✅ Must | — | Diferenciador visual revolucionario. Three.js maduro. Sin riesgo clínico. |
| Tutor IA conversacional (RAG) | ✅ Must | — | Sin tutor IA no es "IA-first". RAG + NLI verification maduro suficiente. |
| Generación de casos clínicos IA | ✅ Should | — | CoD/CoVe para crear casos adaptados a gaps del DKT |
| Generación de resúmenes/documentos | ✅ Must | — | Personalizados por gaps, exportables |
| Generación de imágenes médicas IA | 🔲 | ✅ F2 | Riesgo clínico alto (imágenes sintéticas pueden confundir). Diferir hasta validar. |
| Generación de audio IA (auscultación) | 🔲 | ✅ F2 | Mismo riesgo. Diferir. |

---

## 1. ANATOMÍA 3D INTERACTIVA (Three.js / WebGL)

### 1.1 Visión

El opositor puede rotar, hacer zoom, y clickar estructuras anatómicas en un modelo 3D del cuerpo humano. Al clickar una estructura (ej: válvula mitral), ve:
- Nombre anatómico
- Conceptos clínicos relacionados
- Items MIR asociados a esa estructura
- Link directo a repasar esos items

Esto transforma el estudio de anatomía de memorización pasiva a **exploración espacial activa**.

### 1.2 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-107 | Modelo 3D del cuerpo humano interactivo (Three.js) con capas anatómicas: esqueleto, muscular, vascular, nervioso, órganos. | Must |
| RF-108 | Controles de cámara: rotar (orbit), zoom (dolly), pan, reset view. Touch + mouse. | Must |
| RF-109 | Click en estructura anatómica → tooltip con nombre, descripción, y items MIR asociados. | Must |
| RF-110 | Toggle de capas anatómicas (mostrar/ocultar esqueleto, muscular, vascular, etc.). | Must |
| RF-111 | Modo "exploración libre" y modo "guiado por especialidad" (ej: modo Cardiología resalta solo corazón y vasos). | Must |
| RF-112 | Cross-section / clipping plane: cortar el modelo en un plano para ver interior (ej: corte coronal del tórax). | Should |
| RF-113 | Labels anatómicos con toggle on/off. Bilingüe (español + latín). | Must |
| RF-114 | Integración con DKT: estructuras anatómicas asociadas a concept_tags muestran p_mastery del usuario. | Should |
| RF-115 | Modelos 3D por especialidad: corazón, cerebro, pulmones, abdomen, sistema musculoesquelético. Mínimo 5 modelos en MVP. | Must |
| RF-116 | Optimización: LOD (Level of Detail), frustum culling, lazy loading de modelos. Funciona en mobile (PWA). | Must |
| RF-117 | Anotaciones custom: médico puede añadir pins anatómicos sobre el 3D para preguntas de identificación. | Should |
| RF-118 | Screenshot del 3D: usuario puede capturar una vista y compartirla en foro o grupo. | Should |

### 1.3 Modelo de Datos — PostgreSQL

```sql
-- Modelos 3D anatómicos
CREATE TABLE anatomy_models (
  id              UUID PRIMARY KEY,
  name            TEXT NOT NULL,                    -- "Corazón", "Cerebro", "Tórax"
  specialty_id    UUID NOT NULL REFERENCES specialties(id),
  description     TEXT NULL,
  -- Assets del modelo (glTF/GLB)
  model_url       TEXT NOT NULL,                    -- URL CDN del .glb principal
  model_lod_url   TEXT NULL,                        -- URL CDN versión low-poly (mobile)
  texture_url     TEXT NULL,
  -- Metadatos
  bounding_box    JSONB NOT NULL,                   -- {min: [x,y,z], max: [x,y,z]}
  default_camera  JSONB NOT NULL,                   -- {position: [x,y,z], target: [x,y,z], fov: 45}
  layers          JSONB NOT NULL,                   -- [{id: "skeleton", name: "Esqueleto", visible: true}, ...]
  is_published    BOOLEAN NOT NULL DEFAULT false,
  created_by      UUID NOT NULL REFERENCES medical_contributors(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Estructuras anatómicas dentro de un modelo
CREATE TABLE anatomy_structures (
  id              UUID PRIMARY KEY,
  model_id        UUID NOT NULL REFERENCES anatomy_models(id),
  name_es         TEXT NOT NULL,                    -- "Válvula mitral"
  name_la         TEXT NOT NULL,                    -- "Valva mitralis"
  description     TEXT NULL,
  -- Identificación en el modelo 3D
  mesh_ids        TEXT[] NOT NULL,                  -- IDs de meshes en el glTF que componen esta estructura
  bounding_sphere JSONB NOT NULL,                   -- {center: [x,y,z], radius: 0.5} para raycasting
  -- Vinculación con items MIR
  concept_tags    TEXT[] NOT NULL DEFAULT '{}',     -- tags que conectan con items.concept_tags
  specialty_id    UUID NOT NULL REFERENCES specialties(id),
  layer_id        TEXT NOT NULL,                    -- referencia a anatomy_models.layers[].id
  display_order   INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_anatomy_structures_model ON anatomy_structures (model_id, display_order);
CREATE INDEX idx_anatomy_structures_tags ON anatomy_structures USING GIN (concept_tags);

-- Anotaciones de médicos sobre el 3D
CREATE TABLE anatomy_annotations (
  id              UUID PRIMARY KEY,
  model_id        UUID NOT NULL REFERENCES anatomy_models(id),
  structure_id    UUID NULL REFERENCES anatomy_structures(id),
  created_by      UUID NOT NULL REFERENCES medical_contributors(id),
  -- Posición del pin en el modelo 3D
  position        JSONB NOT NULL,                   -- {x: 0.3, y: 0.4, z: 0.2}
  label           TEXT NOT NULL,
  description     TEXT NULL,
  -- Si la anotación es parte de una pregunta MIR
  item_id         UUID NULL REFERENCES items(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Vistas guardadas por usuarios (screenshots + camera state)
CREATE TABLE user_anatomy_views (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id),
  model_id        UUID NOT NULL REFERENCES anatomy_models(id),
  name            TEXT NOT NULL,
  camera_state    JSONB NOT NULL,                   -- {position, target, fov, clipping_plane?}
  screenshot_url  TEXT NULL,                        -- si capturó screenshot
  structure_id    UUID NULL REFERENCES anatomy_structures(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 1.4 API Contracts — Anatomía 3D

```yaml
GET /api/v1/anatomy/models
  responses:
    200:
      body:
        data: [
          { id: UUID, name: string, specialty_code: string,
            model_url: string, model_lod_url: string,
            layers: [{id, name, visible}], bounding_box: JSON,
            structure_count: int }
        ]

GET /api/v1/anatomy/models/{id}
  responses:
    200:
      body:
        model: AnatomyModel
        structures: [{ id, name_es, name_la, description, mesh_ids, concept_tags, p_mastery?: number }]
        annotations: [AnatomyAnnotation]

GET /api/v1/anatomy/models/{id}/structures/{structure_id}
  responses:
    200:
      body:
        structure: AnatomyStructure
        related_items: [{ item_id: UUID, stem_preview: string, difficulty: number }]
        p_mastery: number                           -- del usuario actual (DKT)

POST /api/v1/anatomy/models/{id}/views
  summary: Guardar una vista de cámara (con o sin screenshot)
  request: { name: string, camera_state: JSON, screenshot_blob?: base64 }
  responses: 201: { view_id: UUID, screenshot_url: string|null }

GET /api/v1/me/anatomy-views
  responses: 200: { data: UserAnatomyView[] }

# WebSocket para sesión anatómica colaborativa (compartir vista en grupo)
# /ws/anatomy/{session_id}
# Events: camera_moved, structure_clicked, layer_toggled, annotation_added
```

### 1.5 Escenarios BDD

```gherkin
Scenario: Opositor explora el corazón en 3D
  Given un opositor estudiando Cardiología
  When abre el modelo 3D del corazón (GET /anatomy/models/{corazon_id})
  Then ve el modelo renderizado con Three.js
  And puede rotar, zoom y pan con touch/mouse
  And ve toggle de capas (paredes, válvulas, vasos coronarios, sistema eléctrico)

Scenario: Click en estructura anatómica
  Given el opositor viendo el corazón 3D
  When clicka en la válvula mitral
  Then aparece tooltip con "Válvula mitral / Valva mitralis"
  And ve descripción clínica
  And ve items MIR relacionados con concept_tag="valvula_mitral"
  And ve su p_mastery en ese concepto (ej: 0.42 — "Necesitas repasar esto")

Scenario: Modo guiado por especialidad
  Given el opositor en modo "Cardiología"
  When activa el modelo 3D
  Then solo se resaltan estructuras cardiacas
  And las demás estructuras se atenúan
  And las estructuras con p_mastery bajo se marcan en rojo (necesitas estudiar)

Scenario: Sesión anatómica colaborativa
  Given un grupo de estudio con sesión activa
  When un miembro rota el corazón 3D
  Then todos los miembros ven la misma rotación via WebSocket
  When un miembro clicka una estructura
  Then todos ven el highlight de esa estructura
```

---

## 2. TUTOR IA CONVERSACIONAL (RAG + LangGraph)

### 2.1 Visión

Un tutor IA que responde preguntas médicas del opositor **ancladas a fuentes oficiales**, con citas trazables y verificación NLI (Natural Language Inference) para impedir alucinaciones. No es un chatbot genérico — es un tutor que:
- Sabe qué estás estudiando (contexto DKT)
- Responde con fuentes verificables
- Genera preguntas de seguimiento adaptadas a tus gaps
- Detecta cuando no sabe y lo dice (anti-alucinación)

### 2.2 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-119 | Tutor IA conversacional accesible desde cualquier pantalla (FAB o panel lateral). | Must |
| RF-120 | RAG médico: respuestas ancladas a fuentes oficiales (guías NICE, Ministerio de Sanidad, sociedades científicas). Citas con referencia + página/sección. | Must |
| RF-121 | Verificación NLI: nodo LangGraph que verifica que la respuesta es sustentada por las fuentes recuperadas. Si no pasa → "No tengo información suficiente sobre eso". | Must |
| RF-122 | Contexto DKT: el tutor sabe el p_mastery del usuario por especialidad y adapta respuestas (más básico si p_mastery bajo, más avanzado si alto). | Must |
| RF-123 | Streaming de respuesta (SSE) — el usuario ve la respuesta generarse en tiempo real. | Must |
| RF-124 | Historial de conversación persistido. El tutor recuerda contexto dentro de la sesión. | Must |
| RF-125 | Preguntas de seguimiento sugeridas por el tutor basadas en la conversación y gaps DKT. | Should |
| RF-126 | Modo "explicame esto": usuario selecciona un fragmento de un item/explanation y pide al tutor que lo explique. | Must |
| RF-127 | Modo "quiz me": usuario pide al tutor que le haga preguntas sobre un tema. Tutor genera preguntas adaptadas. | Should |
| RF-128 | Detección de pregunta fuera de scope médico → "Soy un tutor de preparación MIR. No puedo ayudar con eso." | Must |
| RF-129 | Feedback del usuario sobre respuesta (👍/👎) → log para mejora del RAG. | Should |
| RF-130 | Rate limiting: máximo X mensajes/hora para controlar coste LLM. | Must |
| RF-131 | Multi-idioma: responde en español por defecto, pero puede citar fuentes en inglés si es la única disponible (con traducción del pasaje relevante). | Should |

### 2.3 Arquitectura LangGraph Multi-Agente

```
Usuario pregunta
       │
       ▼
┌──────────────┐
│ Intent       │ ← Clasifica: ¿es pregunta médica? ¿contexto DKT?
│ Classifier   │    → Si no médica: rechazo graceful
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ Query        │ ← Reformula query con contexto de conversación
│ Rewriter     │    y p_mastery del usuario
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ RAG          │ ← RAGFlow: BM25 + vector search (BioBERT embeddings)
│ Retriever    │    RRF fusion, top-K documentos
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ Response     │ ← LLM genera respuesta con contexto recuperado
│ Generator    │    + cita fuentes
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ NLI          │ ← Verifica: ¿la respuesta es sustentada por las fuentes?
│ Verifier     │    Si NO → reintentar con más contexto o "no sé"
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ Follow-up    │ ← Genera 2-3 preguntas de seguimiento
│ Generator    │    basadas en gaps DKT
└──────┬───────┘
       │
       ▼
   Respuesta + citas + follow-ups → usuario (streaming SSE)
```

### 2.4 Modelo de Datos — PostgreSQL + Vector DB

```sql
-- Conversaciones con el tutor
CREATE TABLE tutor_conversations (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id),
  title       TEXT NULL,                           -- auto-generado del primer mensaje
  context     JSONB NULL,                          -- {specialty_focus: "CARD", p_mastery_snapshot: {...}}
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tutor_conversations_user ON tutor_conversations (user_id, updated_at DESC);

-- Mensajes de conversación
CREATE TABLE tutor_messages (
  id              UUID PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES tutor_conversations(id),
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content         TEXT NOT NULL,
  -- Metadatos de la respuesta del tutor
  citations       JSONB NULL,                      -- [{source: "NICE NG185", section: "4.2", url: "...", snippet: "..."}]
  nli_verified    BOOLEAN NULL,                    -- si pasó verificación NLI
  follow_ups      JSONB NULL,                      -- ["¿Qué fármaco es primera línea?", ...]
  feedback        TEXT NULL CHECK (feedback IN ('positive','negative',NULL)),
  tokens_used     INT NULL,
  latency_ms      INT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tutor_messages_conversation ON tutor_messages (conversation_id, created_at);

-- Fuente de conocimiento RAG (catálogo de documentos indexados)
CREATE TABLE rag_sources (
  id            UUID PRIMARY KEY,
  title         TEXT NOT NULL,                     -- "Guía NICE NG185: Hipertensión"
  source_type   TEXT NOT NULL CHECK (source_type IN ('guideline','textbook','official_exam','society_consensus')),
  publisher     TEXT NOT NULL,                     -- "NICE", "Ministerio de Sanidad", "SEC"
  url           TEXT NULL,
  license       TEXT NULL,                         -- tipo de licencia
  language      TEXT NOT NULL DEFAULT 'es',
  indexed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Chunks de documentos indexados en vector DB
CREATE TABLE rag_chunks (
  id            UUID PRIMARY KEY,
  source_id     UUID NOT NULL REFERENCES rag_sources(id),
  chunk_index   INT NOT NULL,
  content       TEXT NOT NULL,                     -- texto del chunk
  embedding     VECTOR(768) NULL,                  -- pgvector (si se usa pgvector) o null si vector DB externo
  metadata      JSONB NULL,                        -- {page: 42, section: "4.2", heading: "Diagnóstico"}
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_id, chunk_index)
);
-- Si pgvector: CREATE INDEX idx_rag_chunks_embedding ON rag_chunks USING ivfflat (embedding vector_cosine_ops);

-- Feedback de respuestas (para mejora del RAG)
CREATE TABLE tutor_feedback_log (
  id            UUID PRIMARY KEY,
  message_id    UUID NOT NULL REFERENCES tutor_messages(id),
  user_id       UUID NOT NULL REFERENCES users(id),
  feedback      TEXT NOT NULL CHECK (feedback IN ('positive','negative')),
  reason        TEXT NULL,                         -- si negative: "inaccurate"|"not_helpful"|"outdated"|"other"
  comment       TEXT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 2.5 API Contracts — Tutor IA

```yaml
POST /api/v1/tutor/conversations
  request: { context?: { specialty_focus?: string, item_id?: UUID } }
  responses: 201: { conversation_id: UUID }

GET /api/v1/tutor/conversations?cursor=&limit=
  responses: 200: { data: TutorConversation[], next_cursor: string|null }

GET /api/v1/tutor/conversations/{id}/messages
  responses: 200: { data: TutorMessage[], next_cursor: string|null }

POST /api/v1/tutor/conversations/{id}/messages
  summary: Enviar mensaje al tutor (streaming SSE)
  request: { content: string, context?: { selected_text?: string, item_id?: UUID } }
  responses:
    200:
      content-type: text/event-stream
      body: SSE stream
        data: { type: "chunk", content: "La hipertensión..." }
        data: { type: "chunk", content: "según las guías NICE..." }
        data: { type: "citations", citations: [{source, section, url, snippet}] }
        data: { type: "follow_ups", suggestions: ["¿Qué fármaco...?", ...] }
        data: { type: "done", message_id: UUID, nli_verified: bool }
    429: RateLimitExceeded
    503: TutorUnavailable

POST /api/v1/tutor/messages/{id}/feedback
  request: { feedback: "positive"|"negative", reason?: string, comment?: string }
  responses: 200: { logged: true }

GET /api/v1/tutor/suggestions
  summary: Preguntas sugeridas basadas en gaps DKT actuales
  responses: 200: { suggestions: [{ text: string, specialty: string, reason: string }] }
```

### 2.6 Escenarios BDD

```gherkin
Scenario: Opositor pregunta al tutor sobre un concepto
  Given un opositor con p_mastery=0.35 en Cardiología estudiando hipertensión
  When envía "¿Cuál es el primera línea para HTA esencial?" al tutor
  Then el tutor responde con streaming SSE
  And la respuesta cita "NICE NG185, sección 4.2"
  And la respuesta pasa verificación NLI (nli_verified=true)
  And sugiere follow-ups: ["¿Qué efectos adversos tiene la ramipril?", "¿Contraindicaciones de IECA?"]

Scenario: Tutor detecta pregunta fuera de scope
  Given un opositor en conversación con el tutor
  When envía "¿Cuál es la capital de Mongolia?"
  Then el tutor responde "Soy un tutor de preparación MIR. No puedo ayudar con eso."

Scenario: Tutor no tiene información suficiente
  Given un opositor preguntando sobre un tema muy específico sin fuentes indexadas
  When envía la pregunta
  Then el tutor responde "No tengo información suficiente sobre eso en mis fuentes verificadas."
  And nli_verified=false
  Y NO inventa información (anti-alucinación)

Scenario: Modo "explicame esto"
  Given un opositor viendo la explicación de un item que no entiende
  When selecciona un fragmento y clicka "Explicar"
  Then el tutor recibe el fragmento como contexto
  And genera una explicación adaptada al p_mastery del usuario
  And cita la fuente original del item
```

---

## 3. GENERACIÓN IA DE CASOS CLÍNICOS (CoD + CoVe)

### 3.1 Visión

El sistema genera casos clínicos MIR **adaptados a los gaps específicos del usuario** identificados por DKT. Usa Chain of Density (CoD) para casos ricos en detalle y Chain of Verification (CoVe) para verificar consistencia clínica.

### 3.2 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-132 | Generación de casos clínicos MIR adaptados a gaps DKT del usuario. | Should |
| RF-133 | Chain of Density (CoD): el LLM genera el caso en 3 pasadas, cada una más densa en detalle clínico. | Should |
| RF-134 | Chain of Verification (CoVe): el LLM verifica consistencia clínica del caso (síntomas coherentes con diagnóstico, labs coherentes con fisiopatología). | Should |
| RF-135 | Generación de 4-5 opciones de respuesta con una correcta y distractores plausibles. | Should |
| RF-136 | Explicación generada con cita a fuente oficial (RAG). | Should |
| RF-137 | Validación médica: todo caso generado entra a cola de revisión (draft → pending_review). No se publica sin validación humana. | Must |
| RF-138 | Parámetros de generación: especialidad, dificultad target (irt_b), número de opciones, tipo (caso clínico / pregunta directa / interpretación de imagen). | Should |
| RF-139 | Batch generation: generar N casos de una especialidad concreta para alimentar el banco. | Could |
| RF-140 | Feedback loop: si un caso generado tiene drift IRT tras uso real → marcar para regeneración o retirar. | Should |

### 3.3 Flujo de Generación

```
1. DKT identifica gap: p_mastery=0.30 en "Farmacología Cardio"
2. Sistema selecciona parámetros: {specialty: "CARD", concept: "farmaco_cardio", difficulty: 0.5, type: "clinical_case"}
3. CoD Pass 1: LLM genera caso básico
4. CoD Pass 2: LLM densifica con más detalle clínico
5. CoD Pass 3: LLM añade matices, labs, imagen si aplica
6. CoVe: LLM verifica consistencia (¿los síntomas encajan con el dx? ¿los labs son coherentes?)
7. RAG: recuperar fuente oficial para la explicación
8. Generar opciones + distractores
9. NLI: verificar que la explicación es sustentada por la fuente
10. Guardar como item status=draft → cola de revisión médica
11. Médico valida → status=validated → entra al banco
```

### 3.4 Modelo de Datos

```sql
-- Jobs de generación IA
CREATE TABLE ai_generation_jobs (
  id              UUID PRIMARY KEY,
  type            TEXT NOT NULL CHECK (type IN ('clinical_case','question','document','summary')),
  user_id         UUID NULL REFERENCES users(id),   -- NULL si es batch para banco
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','generating','review','completed','failed')),
  params          JSONB NOT NULL,                   -- {specialty, concept, difficulty, type, count}
  result_item_ids UUID[] NOT NULL DEFAULT '{}',     -- items generados
  error           TEXT NULL,
  cod_passes      INT NULL,                         -- número de pasadas CoD completadas
  cove_verified   BOOLEAN NULL,
  nli_verified    BOOLEAN NULL,
  tokens_used     INT NULL,
  cost_usd        NUMERIC(8,4) NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ NULL
);
CREATE INDEX idx_ai_gen_jobs_status ON ai_generation_jobs (status, created_at);

-- Metadatos de generación en items (extiende items existente)
-- Se añade a tabla items:
-- ai_generated    BOOLEAN NOT NULL DEFAULT false,
-- generation_job_id UUID NULL REFERENCES ai_generation_jobs(id),
-- ai_model        TEXT NULL,                        -- "gpt-4-2024", "claude-opus-4.6", etc.
```

### 3.5 API Contracts — Generación IA

```yaml
POST /api/v1/ai/generate-case
  summary: Generar caso clínico adaptado a gaps del usuario
  request:
    body:
      specialty?: UUID          -- si null, usa gaps DKT del usuario
      concept_tags?: string[]
      difficulty?: number       -- irt_b target
      type: "clinical_case"|"direct_question"|"image_interpretation"
      count?: int               -- default 1, max 5
  responses:
    202: { job_id: UUID, estimated_time_sec: int }
    429: GenerationLimitExceeded

GET /api/v1/ai/generation-jobs/{id}
  responses:
    200:
      body:
        job: AIGenerationJob
        items: [ItemPublic]     -- si completed, los items generados (status=draft)

POST /api/v1/ai/generate-batch
  summary: Batch generation para alimentar banco (solo admin/contributor)
  request:
    body:
      specialty: UUID, count: int(1-50), difficulty_range: [min, max]
  responses:
    202: { job_id: UUID }
    403: Forbidden
```

### 3.6 Escenario BDD

```gherkin
Scenario: Generar caso clínico adaptado a gap DKT
  Given un opositor con p_mastery=0.30 en "Farmacología Cardio"
  When solicita generar un caso (POST /ai/generate-case)
  Then el sistema identifica el gap y selecciona parámetros
  And ejecuta CoD (3 pasadas) + CoVe (verificación clínica)
  And genera item con status=draft
  And el item entra a cola de revisión médica
  And NO se sirve al usuario hasta que un médico lo valide

Scenario: Médico valida caso generado por IA
  Given un caso generado por IA en status=pending_review
  When un MedicalContributor con can_validate lo revisa (POST /items/{id}/validate)
  And aprueba con irt_seed
  Then status=validated y calibration_status=provisional
  Y el item entra al banco para FSRS/CAT
```

---

## 4. GENERACIÓN DE DOCUMENTOS Y RESÚMENES PERSONALIZADOS

### 4.1 Visión

El sistema genera documentos de estudio **personalizados** según los gaps del usuario:
- Resúmenes de especialidad enfocados en lo que NO sabe
- Mapas conceptuales generados
- "Study sheets" una página con lo esencial de un tema
- PDFs exportables con tu progreso y gaps

### 4.2 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-141 | Generación de resumen personalizado por especialidad: enfocado en conceptos con p_mastery bajo, omitiendo lo que ya domina. | Must |
| RF-142 | Generación de "study sheet" una página: concepto clave, fórmulas, mnemotecnia, errores comunes, items relacionados. | Must |
| RF-143 | Export a PDF con branding MIR EdTech. Incluye progreso del usuario + gaps + resumen. | Should |
| RF-144 | Generación de mapa conceptual (Mermaid diagram) de un tema, mostrando relaciones entre conceptos. | Should |
| RF-145 | Documentos anclados a fuentes RAG (mismo principio que tutor: citas trazables, NLI verification). | Must |
| RF-146 | Versionado: si el usuario regenera un documento, se guarda la versión anterior. | Should |
| RF-147 | Compartir documento en grupo/foro. | Should |

### 4.3 Modelo de Datos

```sql
-- Documentos generados
CREATE TABLE generated_documents (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id),
  type            TEXT NOT NULL CHECK (type IN ('specialty_summary','study_sheet','concept_map','progress_report')),
  title           TEXT NOT NULL,
  specialty_id    UUID NULL REFERENCES specialties(id),
  concept_tags    TEXT[] NOT NULL DEFAULT '{}',
  content_markdown TEXT NOT NULL,                   -- contenido en Markdown
  content_pdf_url TEXT NULL,                        -- URL del PDF generado
  citations       JSONB NULL,                       -- [{source, section, url}]
  nli_verified    BOOLEAN NOT NULL DEFAULT false,
  version         INT NOT NULL DEFAULT 1,
  previous_version_id UUID NULL REFERENCES generated_documents(id),
  is_shared       BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_generated_docs_user ON generated_documents (user_id, created_at DESC);
```

### 4.4 API Contracts — Documentos

```yaml
POST /api/v1/documents/generate
  summary: Generar documento personalizado
  request:
    body:
      type: "specialty_summary"|"study_sheet"|"concept_map"|"progress_report"
      specialty_id?: UUID
      concept_tags?: string[]
  responses:
    202: { job_id: UUID }
    429: RateLimitExceeded

GET /api/v1/documents/{id}
  responses: 200: { document: GeneratedDocument }

GET /api/v1/documents?type=&cursor=&limit=
  responses: 200: { data: GeneratedDocument[], next_cursor: string|null }

POST /api/v1/documents/{id}/export-pdf
  responses: 200: { pdf_url: string, expires_in: 3600 }

POST /api/v1/documents/{id}/share
  request: { target: "group"|"forum", group_id?: UUID }
  responses: 200: { shared: true, share_url: string }
```

### 4.5 Escenario BDD

```gherkin
Scenario: Generar resumen personalizado de Cardiología
  Given un opositor con p_mastery variado en Cardiología (0.30 farmaco, 0.85 ECG, 0.50 valvulopatías)
  When solicita resumen de Cardiología (POST /documents/generate type=specialty_summary)
  Then el documento se enfoca en farmacología (p_mastery=0.30) y valvulopatías (0.50)
  And omite ECG (p_mastery=0.85 — ya dominado)
  And incluye citas a fuentes oficiales
  Y pasa NLI verification
  And se puede exportar a PDF
```

---

## 5. GENERACIÓN DE IMÁGENES MÉDICAS IA (FASE 2)

### 5.1 Visión

Generar imágenes médicas sintéticas para casos clínicos: radiografías, ECGs, imágenes dermatológicas. **Diferido a Fase 2** por riesgo clínico (imágenes sintéticas pueden confundir si no son perfectas).

### 5.2 Requisitos Funcionales (F2)

| ID | Requisito | Prioridad |
|---|---|---|
| RF-148 | Generación de ECG sintéticos con patología específica (fibrilación auricular, bloqueo de rama, etc.). | F2-Could |
| RF-149 | Generación de imágenes dermatológicas sintéticas (lesiones, erupciones). | F2-Could |
| RF-150 | Generación de radiografías sintéticas con hallazgos específicos. | F2-Could |
| RF-151 | Validación médica obligatoria antes de publicar cualquier imagen generada. | F2-Must |
| RF-152 | Marca de agua "IA generada" en toda imagen sintética para transparencia. | F2-Must |

> No se especifica modelo de datos ni API para F2 hasta que se valide viabilidad técnica y ética.

---

## Resumen de RFs añadidos (RF-107 a RF-152)

| Rango | Categoría | Count | MVP/F2 |
|-------|-----------|-------|--------|
| RF-107 a RF-118 | Anatomía 3D interactiva (Three.js) | 12 | MVP |
| RF-119 a RF-131 | Tutor IA conversacional (RAG + LangGraph) | 13 | MVP |
| RF-132 a RF-140 | Generación de casos clínicos IA (CoD + CoVe) | 9 | MVP (Should) |
| RF-141 a RF-147 | Documentos y resúmenes personalizados | 7 | MVP |
| RF-148 a RF-152 | Generación de imágenes médicas IA | 5 | F2 |
| **Total** | | **46 RFs nuevos** | |

## Modelos de datos nuevos

### PostgreSQL (8 tablas nuevas)
`anatomy_models`, `anatomy_structures`, `anatomy_annotations`, `user_anatomy_views`, `tutor_conversations`, `tutor_messages`, `rag_sources`, `rag_chunks` (con pgvector), `tutor_feedback_log`, `ai_generation_jobs`, `generated_documents`

### Cambios a tablas existentes
- `items`: + `ai_generated` (BOOLEAN), `generation_job_id` (UUID FK), `ai_model` (TEXT)

### Vector DB
- `rag_chunks.embedding` — pgvector (768 dims, BioBERT) o vector DB externo (Qdrant) si escala

## Dependencias nuevas

| Componente | Librería / Servicio | Uso |
|---|---|---|
| 3D rendering | Three.js + @react-three/fiber + @react-three/drei | Anatomía 3D interactiva |
| 3D models | glTF/GLB format | Modelos anatómicos |
| RAG | RAGFlow + BioBERT embeddings + BM25 + RRF | Recuperación de fuentes médicas |
| Multi-agente | LangGraph (Python) | Orquestación: Intent → RAG → NLI → Follow-up |
| NLI | modelo NLI (DeBERTa-v3-large-mnli o similar) | Verificación anti-alucinación |
| LLM | GPT-4 / Claude / MedLM (capa abstracta multi-proveedor) | Generación de respuestas, casos, documentos |
| PDF generation | Puppeteer / React-PDF | Export de documentos |
| Vector search | pgvector (MVP) → Qdrant (si escala) | Embeddings RAG |

## Orden de migraciones (Alembic — extensión v3)

```
[... migraciones v1 y v2 ...]
→ anatomy_models → anatomy_structures → anatomy_annotations → user_anatomy_views
→ tutor_conversations → tutor_messages → rag_sources → rag_chunks (+ pgvector extension)
→ tutor_feedback_log
→ ai_generation_jobs
→ generated_documents
→ ALTER items ADD ai_generated BOOLEAN DEFAULT false, generation_job_id UUID, ai_model TEXT
```
