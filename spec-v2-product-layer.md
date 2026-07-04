# Spec v2 — Capa de Producto + Gamificación Social Positiva

> Ampliación de la Spec v1 (motor algorítmico). Continúa desde RF-26.
> Principio fundacional: **auto-comparación como motor de motivación** — el usuario compite contra su yo del pasado, no contra otros.
> **Estado de implementación (archive, 2026-07-04)**: ver `spec-status-matrix.md` — RF-26 a RF-106.

---

## 1. MULTIUSUARIO / SOCIAL

### 1.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-26 | Creación de grupos de estudio (públicos, privados, o por código de invitación) con nombre, descripción, especialidad focus, y meta grupal. | Must |
| RF-27 | Roles de grupo: `admin` (creador, gestiona miembros/metas) y `member`. Transferencia de admin. | Must |
| RF-28 | Metas grupales compartidas cuantificables (ej: "completar 500 tarjetas esta semana", "todos superan 70% en simulacro Cardio"). Seguimiento de progreso agregado. | Must |
| RF-29 | Feed de actividad del grupo (opt-in): "María completó 20 tarjetas", "Grupo alcanzó 60% de la meta semanal". No expone notas ni p_mastery individuales. | Should |
| RF-30 | Chat/mensajería dentro del grupo (texto, no media en v1). Mensajes persistidos con paginación. | Should |
| RF-31 | Sesiones de estudio colaborativas en tiempo real: todos los miembros ven la misma pregunta simultáneamente, responden, y ven resultados agregados. | Must |
| RF-32 | Modo "study buddy": emparejamiento 1:1 o 2-3 personas para repaso conjunto asíncrono o síncrono. | Should |
| RF-33 | Presencia en tiempo real: indicador de quién está online y qué está estudiando (opt-in por usuario). | Should |
| RF-34 | Mentoría médico→opositor: médicos validadores ofrecen tutorías 1:1 programadas con seguimiento de progreso del mentorado. | Should |
| RF-35 | Foros de discusión por especialidad/concepto/ítem. Hilos con Q&A, votación de respuestas, marcar como resuelto, tags por especialidad. | Must |
| RF-36 | Búsqueda dentro de foros (full-text) y filtros por especialidad, estado (resuelto/abierto), tags. | Should |

### 1.2 Modelo de Datos — PostgreSQL (grupos, mentoría, foros)

```sql
-- Grupos de estudio
CREATE TABLE study_groups (
  id              UUID PRIMARY KEY,
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 3 AND 100),
  description     TEXT NULL,
  specialty_id    UUID NULL REFERENCES specialties(id),
  visibility      TEXT NOT NULL DEFAULT 'private'
                    CHECK (visibility IN ('public','private','code')),
  invite_code     TEXT UNIQUE NULL,               -- generado si visibility='code'
  max_members     INT NOT NULL DEFAULT 50 CHECK (max_members BETWEEN 2 AND 500),
  current_members INT NOT NULL DEFAULT 1,
  created_by      UUID NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ NULL
);

-- Membresía de grupos
CREATE TABLE group_memberships (
  group_id    UUID NOT NULL REFERENCES study_groups(id),
  user_id     UUID NOT NULL REFERENCES users(id),
  role        TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member')),
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at     TIMESTAMPTZ NULL,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX idx_group_memberships_user ON group_memberships (user_id) WHERE left_at IS NULL;

-- Metas grupales
CREATE TABLE group_goals (
  id            UUID PRIMARY KEY,
  group_id      UUID NOT NULL REFERENCES study_groups(id),
  type          TEXT NOT NULL CHECK (type IN ('total_reviews','members_pass_threshold','streak_days','simulacros_completed')),
  target_value  INT NOT NULL CHECK (target_value > 0),
  period_start  TIMESTAMPTZ NOT NULL,
  period_end    TIMESTAMPTZ NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','failed','cancelled')),
  progress      INT NOT NULL DEFAULT 0,
  reward_xp     INT NOT NULL DEFAULT 0,
  reward_badge  UUID NULL REFERENCES badges(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at  TIMESTAMPTZ NULL
);

-- Chat de grupo
CREATE TABLE group_messages (
  id          UUID PRIMARY KEY,
  group_id    UUID NOT NULL REFERENCES study_groups(id),
  user_id     UUID NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ NULL
);
CREATE INDEX idx_group_messages_group_time ON group_messages (group_id, created_at DESC);

-- Mentoría
CREATE TABLE mentorships (
  id            UUID PRIMARY KEY,
  mentor_id     UUID NOT NULL REFERENCES medical_contributors(id),
  mentee_id     UUID NOT NULL REFERENCES users(id),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','cancelled')),
  specialty_id  UUID NULL REFERENCES specialties(id),
  goals         JSONB NULL,                      -- {target_netas: 180, focus_areas: ["CARD","NEFRO"]}
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at      TIMESTAMPTZ NULL,
  UNIQUE (mentor_id, mentee_id, started_at)
);

-- Sesiones de mentoría programadas
CREATE TABLE mentorship_sessions (
  id            UUID PRIMARY KEY,
  mentorship_id UUID NOT NULL REFERENCES mentorships(id),
  scheduled_at  TIMESTAMPTZ NOT NULL,
  duration_min  INT NOT NULL DEFAULT 60 CHECK (duration_min BETWEEN 15 AND 180),
  status        TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled','no_show')),
  notes         TEXT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Foros: hilos
CREATE TABLE forum_threads (
  id            UUID PRIMARY KEY,
  title         TEXT NOT NULL CHECK (length(title) BETWEEN 5 AND 200),
  body          TEXT NOT NULL,
  specialty_id  UUID NULL REFERENCES specialties(id),
  item_id       UUID NULL REFERENCES items(id),   -- si la discusión es sobre un ítem específico
  author_id     UUID NOT NULL REFERENCES users(id),
  tags          TEXT[] NOT NULL DEFAULT '{}',
  is_resolved   BOOLEAN NOT NULL DEFAULT false,
  view_count    INT NOT NULL DEFAULT 0,
  reply_count   INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ NULL
);
CREATE INDEX idx_forum_threads_specialty ON forum_threads (specialty_id, created_at DESC) WHERE deleted_at IS NULL;

-- Foros: respuestas
CREATE TABLE forum_replies (
  id          UUID PRIMARY KEY,
  thread_id   UUID NOT NULL REFERENCES forum_threads(id),
  author_id   UUID NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL,
  upvotes     INT NOT NULL DEFAULT 0,
  is_accepted BOOLEAN NOT NULL DEFAULT false,     -- marcada como respuesta correcta por el OP
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ NULL
);
CREATE INDEX idx_forum_replies_thread ON forum_replies (thread_id, created_at);

-- Votos de respuestas
CREATE TABLE forum_reply_votes (
  reply_id  UUID NOT NULL REFERENCES forum_replies(id),
  user_id   UUID NOT NULL REFERENCES users(id),
  vote      SMALLINT NOT NULL CHECK (vote IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (reply_id, user_id)
);
```

### 1.3 Modelo de Datos — NoSQL (MongoDB — sesiones tiempo real)

Las sesiones colaborativas en tiempo real requieren baja latencia de escritura, esquema flexible y datos semi-efímeros. MongoDB es ideal.

```javascript
// DB: mir_sessions
// Collection: collaborative_sessions

{
  _id: ObjectId,
  type: "group_study" | "study_buddy" | "simulacro_group",
  group_id: "UUID",              // referencia a study_groups (PostgreSQL)
  created_by: "UUID",
  status: "waiting" | "active" | "completed" | "abandoned",
  config: {
    mode: "synchronized" | "async_buddy",     // sync: todos ven misma pregunta
    item_pool: ["UUID", "UUID", ...],          // items seleccionados para la sesión
    total_items: 20,
    specialty_filter: "CARD",
    time_per_item_sec: 60
  },
  participants: [
    {
      user_id: "UUID",
      display_name: "Lucía",
      joined_at: ISODate,
      presence: "online" | "away" | "offline",
      current_state: { item_index: 0, answered: false }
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
  started_at: ISODate,
  completed_at: ISODate,
  created_at: ISODate
}

// Indexes:
// { group_id: 1, status: 1 }
// { "participants.user_id": 1, status: 1 }
// { created_at: -1 }
// TTL index: { completed_at: 1 }, expireAfterSeconds: 86400 * 30  -- auto-purge tras 30 días completada
```

```javascript
// Collection: presence
// Presencia en tiempo real (TTL corto — heartbeat)

{
  _id: ObjectId,
  user_id: "UUID",
  context: "studying" | "in_session" | "browsing",
  activity: { type: "review", item_id: "UUID" },
  group_id: "UUID",              // si está en un grupo
  last_heartbeat: ISODate,
  expires_at: ISODate            // TTL: 60s sin heartbeat → offline
}
// TTL index: { expires_at: 1 }, expireAfterSeconds: 0  -- auto-delete al expirar
```

### 1.4 API Contracts — Social

```yaml
# Grupos
POST /api/v1/groups
  request: { name: string, description?: string, specialty_id?: UUID, visibility: "public"|"private"|"code" }
  responses: 201: { group_id: UUID, invite_code: string|null }, 422: ValidationError

GET /api/v1/groups?cursor=&limit=
  responses: 200: { data: GroupSummary[], next_cursor: string|null }

POST /api/v1/groups/{id}/join
  request: { invite_code?: string }
  responses: 200: { role: "member" }, 403: GroupFull|InvalidCode, 409: AlreadyMember

POST /api/v1/groups/{id}/leave
  responses: 200: { left: true }, 403: LastAdminCannotLeave

GET /api/v1/groups/{id}/feed?cursor=&limit=
  responses: 200: { data: GroupActivity[], next_cursor: string|null }

# Metas grupales
POST /api/v1/groups/{id}/goals
  request: { type: string, target_value: int, period_end: ISO-8601, reward_xp?: int }
  responses: 201: { goal_id: UUID }, 403: NotAdmin

GET /api/v1/groups/{id}/goals
  responses: 200: { data: GroupGoal[] }

# Chat de grupo
POST /api/v1/groups/{id}/messages
  request: { body: string(1-2000) }
  responses: 201: { message_id: UUID, created_at: ISO-8601 }

GET /api/v1/groups/{id}/messages?cursor=&limit=
  responses: 200: { data: GroupMessage[], next_cursor: string|null }

# Sesiones colaborativas (WebSocket + REST)
POST /api/v1/sessions/start
  request: { group_id: UUID, type: "group_study"|"study_buddy", config: SessionConfig }
  responses: 201: { session_id: string, ws_url: string }, 409: ActiveSessionExists

GET /api/v1/sessions/{id}
  responses: 200: { session: CollaborativeSession }, 404: NotFound

POST /api/v1/sessions/{id}/answer
  request: { item_id: UUID, selected_option: string, response_time_ms: int }
  responses: 200: { aggregate: { correct_count, total, avg_time_ms }, next_item: ItemPublic|null }

# WebSocket: /ws/sessions/{id}
# Events: participant_joined, participant_left, item_revealed, item_answered,
#         results_aggregated, chat_message, session_completed

# Foros
POST /api/v1/forum/threads
  request: { title: string(5-200), body: string, specialty_id?: UUID, item_id?: UUID, tags?: string[] }
  responses: 201: { thread_id: UUID }

GET /api/v1/forum/threads?specialty=&status=&cursor=&limit=
  responses: 200: { data: ForumThread[], next_cursor: string|null }

POST /api/v1/forum/threads/{id}/replies
  request: { body: string }
  responses: 201: { reply_id: UUID }

POST /api/v1/forum/replies/{id}/vote
  request: { vote: 1|-1 }
  responses: 200: { upvotes: int }, 409: AlreadyVoted

POST /api/v1/forum/threads/{id}/accept
  request: { reply_id: UUID }
  responses: 200: { is_resolved: true, accepted_reply_id: UUID }, 403: NotAuthor

# Mentoría
POST /api/v1/mentorships
  request: { mentee_id: UUID, specialty_id?: UUID, goals?: JSON }
  responses: 201: { mentorship_id: UUID }, 403: NotContributor

POST /api/v1/mentorships/{id}/sessions
  request: { scheduled_at: ISO-8601, duration_min?: int }
  responses: 201: { session_id: UUID }
```

### 1.5 Escenarios BDD

```gherkin
Scenario: Crear grupo de estudio y invitar miembros
  Given un opositor registrado
  When crea un grupo privado con código de invitación (POST /groups)
  Then el grupo se crea con invite_code generado
  And es automáticamente admin del grupo
  When otro opositor usa el invite_code (POST /groups/{id}/join)
  Then se une como member
  And current_members incrementa a 2

Scenario: Sesión de estudio colaborativa sincronizada
  Given un grupo con 4 miembros y una sesión "group_study" activa
  When el admin inicia la sesión (POST /sessions/start)
  Then todos los miembros reciben via WebSocket el evento "item_revealed"
  When cada miembro responde (POST /sessions/{id}/answer)
  Then el sistema agrega resultados y muestra {correct_count, total, avg_time_ms}
  And revela el siguiente ítem a todos simultáneamente

Scenario: Foro — preguntar y resolver duda
  Given un opositor con duda sobre un ítem de Cardiología
  When crea un hilo de foro vinculado al ítem (POST /forum/threads)
  Then el hilo aparece como "no resuelto" en el foro de Cardiología
  When otro usuario responde y el OP la marca como aceptada (POST /forum/threads/{id}/accept)
  Then el hilo se marca "is_resolved=true"
  And el autor de la respuesta gana XP de "ayuda a la comunidad"
```

---

## 2. GAMIFICACIÓN SOCIAL POSITIVA

### 2.1 Principio Fundacional: Auto-comparación

> El motor psicológico principal es **ver tu propia curva de mejora**. La gamificación social (grupos, desafíos colaborativos, kudos) es complementaria — añade belonging y accountability, pero el núcleo es la auto-mejora visible.

### 2.2 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-37 | Sistema de badges/logros: constancia (7/30/100 días), dominio de especialidad, ayuda a comunidad, hitos de simulacro. Badges compartibles. | Must |
| RF-38 | Streak diaria individual con contador visible. Congelar streak (1 freeze/día, respetando fatiga — si fatiga=red, el freeze es automático). | Must |
| RF-39 | Streak grupal: el grupo mantiene X días activos. Si todos los miembros estudian un día, cuenta. | Should |
| RF-40 | Desafíos colaborativos: "Reto semanal: el grupo completa 1000 tarjetas". Recompensa grupal (badge colectivo, XP bonus). | Should |
| RF-41 | XP por estudiar (10/tarjeta), repasar (5), completar simulacro (50), ayudar en foros (15 por respuesta aceptada), crear ítems validados (100). | Must |
| RF-42 | Niveles personales basados en XP acumulada. **NO leaderboards crudos**. En su lugar, "leagues" colaborativas donde el grupo avanza junto. | Must |
| RF-43 | Kudos entre usuarios: enviar reconocimiento ("¡Buen trabajo!", "¡Gran racha!"). No compara notas, solo celebra. | Should |
| RF-44 | Perfil social opt-in: usuario decide qué mostrar (logros, especialidades en progreso, streak, bio, especialidad objetivo, año MIR). **NO mostrar notas de simulacros ni p_mastery a otros.** | Must |
| RF-45 | **Timeline "Tu viaje MIR"**: visualización de la evolución personal con hitos. "Hace 30 días tu p_mastery en Cardio era 0.45, ahora 0.78 — ¡mejoraste 73%!". | Must |
| RF-46 | Notificaciones de auto-mejora: "¡Has mejorado 15% en Nefrología desde el mes pasado!", "¡Superaste tu récord de streak: 45 vs 23 días!". | Must |
| RF-47 | Reporte semanal automático: delta vs semana anterior (tiempo estudio, accuracy, p_mastery, θ). **No compara con cohorte.** | Should |
| RF-48 | Récords personales: mejor semana (horas), mejor simulacro (θ), racha más larga. Celebración al superar un récord propio. | Must |

### 2.3 Modelo de Datos — PostgreSQL

```sql
-- Badges definidos
CREATE TABLE badges (
  id           UUID PRIMARY KEY,
  code         TEXT UNIQUE NOT NULL,              -- 'streak_30', 'cardio_master', 'community_helper_50'
  name         TEXT NOT NULL,
  description  TEXT NOT NULL,
  icon         TEXT NOT NULL,                     -- emoji o referencia a asset
  category     TEXT NOT NULL CHECK (category IN ('streak','mastery','community','simulacro','milestone','group')),
  xp_reward    INT NOT NULL DEFAULT 0,
  criteria     JSONB NOT NULL,                    -- {type: "streak_days", value: 30} | {type: "specialty_mastery", specialty: "CARD", threshold: 0.85}
  is_shareable BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Badges ganados por usuarios
CREATE TABLE user_badges (
  user_id     UUID NOT NULL REFERENCES users(id),
  badge_id    UUID NOT NULL REFERENCES badges(id),
  awarded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata    JSONB NULL,                         -- {streak_days: 30, specialty: "CARD", previous_best: 23}
  PRIMARY KEY (user_id, badge_id)
);

-- XP y niveles
CREATE TABLE user_xp (
  user_id          UUID PRIMARY KEY REFERENCES users(id),
  total_xp         INT NOT NULL DEFAULT 0,
  current_level    INT NOT NULL DEFAULT 1,
  xp_to_next_level INT NOT NULL DEFAULT 100,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Log de XP (auditoría)
CREATE TABLE xp_log (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id),
  amount      INT NOT NULL,                       -- positivo o negativo
  reason      TEXT NOT NULL CHECK (reason IN ('review','simulacro','forum_help','item_created','badge_reward','group_goal','streak_bonus')),
  reference   JSONB NULL,                         -- {item_id, thread_id, badge_id, goal_id}
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_xp_log_user ON xp_log (user_id, created_at DESC);

-- Streaks
CREATE TABLE user_streaks (
  user_id          UUID PRIMARY KEY REFERENCES users(id),
  current_streak   INT NOT NULL DEFAULT 0,
  longest_streak   INT NOT NULL DEFAULT 0,
  last_study_date  DATE NULL,
  freezes_available INT NOT NULL DEFAULT 2 CHECK (freezes_available BETWEEN 0 AND 5),
  frozen_dates     DATE[] NOT NULL DEFAULT '{}',  -- fechas congeladas
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Récords personales
CREATE TABLE user_records (
  user_id     UUID NOT NULL REFERENCES users(id),
  record_type TEXT NOT NULL CHECK (record_type IN ('best_week_hours','best_simulacro_theta','longest_streak','most_xp_week','best_accuracy_week')),
  value       NUMERIC(10,4) NOT NULL,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata    JSONB NULL,                         -- {week_start, theta, simulacro_id}
  PRIMARY KEY (user_id, record_type)
);

-- Kudos entre usuarios
CREATE TABLE user_kudos (
  id          UUID PRIMARY KEY,
  from_user   UUID NOT NULL REFERENCES users(id),
  to_user     UUID NOT NULL REFERENCES users(id),
  type        TEXT NOT NULL CHECK (type IN ('great_job','amazing_streak','helpful_answer','study_dedication')),
  message     TEXT NULL CHECK (length(message) <= 200),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_user <> to_user)
);
CREATE INDEX idx_kudos_to_user ON user_kudos (to_user, created_at DESC);

-- Perfil social (opt-in)
CREATE TABLE user_profiles (
  user_id            UUID PRIMARY KEY REFERENCES users(id),
  bio                TEXT NULL CHECK (length(bio) <= 500),
  target_specialty   TEXT NULL,                   -- especialidad MIR deseada
  exam_year          INT NULL,                     -- año del MIR que presenta
  show_badges        BOOLEAN NOT NULL DEFAULT true,
  show_streak        BOOLEAN NOT NULL DEFAULT true,
  show_specialties   BOOLEAN NOT NULL DEFAULT true,
  show_bio           BOOLEAN NOT NULL DEFAULT true,
  is_public          BOOLEAN NOT NULL DEFAULT false, -- perfil visible a otros
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Timeline de evolución personal (snapshots periódicos)
CREATE TABLE user_evolution_snapshots (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id),
  snapshot_date   DATE NOT NULL,
  total_xp        INT NOT NULL,
  current_level   INT NOT NULL,
  current_streak  INT NOT NULL,
  avg_p_mastery   NUMERIC(5,4),                    -- promedio de p_mastery en tracking
  latest_theta    NUMERIC(6,4),                    -- θ del último simulacro
  total_study_hours NUMERIC(8,2),
  specialties_tracking INT,
  metadata        JSONB NULL,                      -- {per_specialty: {CARD: 0.45, NEFRO: 0.62, ...}}
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, snapshot_date)
);
CREATE INDEX idx_evolution_user_date ON user_evolution_snapshots (user_id, snapshot_date DESC);
```

### 2.4 API Contracts — Gamificación

```yaml
GET /api/v1/me/evolution
  summary: Timeline "Tu viaje MIR" — auto-comparación con tu yo pasado
  query: { period?: "week"|"month"|"all" }
  responses:
    200:
      body:
        current:
          total_xp: int, current_level: int, current_streak: int,
          avg_p_mastery: number, latest_theta: number, total_study_hours: number
        comparison:
          vs_last_week: { study_hours_delta: number, accuracy_delta: number, p_mastery_delta: number }
          vs_last_month: { ... }
          vs_start: { ... }                        -- vs tu baseline del onboarding
        milestones:
          [ { date: ISO-8601, type: "streak_record"|"mastery_threshold"|"level_up"|"theta_milestone",
              description: string, value: number, previous_value: number } ]
        records:
          [ { record_type: string, value: number, achieved_at: ISO-8601 } ]
        chart_data:
          [ { date: ISO-8601, p_mastery: number, theta: number, study_hours: number, xp: int } ]

GET /api/v1/me/badges
  responses: 200: { earned: Badge[], available: BadgeWithProgress[] }

GET /api/v1/me/streak
  responses: 200: { current: int, longest: int, freezes_available: int, last_study_date: date }

POST /api/v1/users/{id}/kudos
  request: { type: "great_job"|"amazing_streak"|"helpful_answer"|"study_dedication", message?: string }
  responses: 201: { kudos_id: UUID }, 422: CannotKudosSelf

GET /api/v1/users/{id}/profile
  responses:
    200: { display_name, bio?, target_specialty?, exam_year?, badges: Badge[], streak: int, level: int }
    403: ProfileNotPublic, 404: NotFound

PATCH /api/v1/me/profile
  request: { bio?, target_specialty?, exam_year?, show_badges?, show_streak?, is_public? }
  responses: 200: { profile: UserProfile }
```

### 2.5 Escenarios BDD

```gherkin
Scenario: Usuario ve su mejora personal
  Given un opositor con 30 días de historial y baseline p_mastery=0.45 en Cardio
  When consulta GET /me/evolution?period=month
  Then ve su p_mastery actual (0.78) vs hace 30 días (0.45)
  And ve "¡Has mejorado 73% en Cardiología!"
  And ve sus récords personales (mejor semana, mejor θ, racha más larga)
  And NO ve comparaciones con otros usuarios

Scenario: Superar récord personal de streak
  Given un opositor con longest_streak=23 y current_streak=23
  When estudia el día 24 (POST /review)
  Then current_streak=24 y longest_streak=24
  And recibe notificación "¡Superaste tu récord: 24 vs 23 días!"
  And se le otorga el badge "streak_30" si alcanza 30

Scenario: Congelar streak por fatiga
  Given un opositor con current_streak=15, freezes_available=2, y fatiga=red
  When no estudia un día
  Then el sistema aplica freeze automático (fatiga=red → freeze gratis)
  And current_streak se mantiene en 15
  And freezes_available decrementa a 1

Scenario: Desafío colaborativo completado
  Given un grupo con meta "completar 500 tarjetas esta semana" en 60% de progreso
  When los miembros completan las 200 tarjetas restantes
  Then la meta se marca "completed"
  And todos los miembros reciben XP bonus y badge colectivo
  And el feed del grupo muestra "¡Meta alcanzada! 500 tarjetas completadas"
```

---

## 3. MEDIA RICO — Imágenes/Audio/Video

### 3.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-49 | Items con imágenes: radiología, anatomía, histología, dermatología. Múltiples imágenes por item (1:N). | Must |
| RF-50 | Upload de imágenes por médicos contribuidores. Formatos: JPEG, PNG, WebP. Compresión automática a WebP/AVIF. Máximo 10MB por imagen. | Must |
| RF-51 | CDN para entrega de media (Cloudflare R2 o AWS CloudFront). URLs firmadas con expiración. | Must |
| RF-52 | Anotaciones sobre imágenes: marcar región de interés (coordenadas relativas) para preguntas de interpretación. | Should |
| RF-53 | Items con audio: auscultación cardíaca, auscultación pulmonar. Formatos: MP3, OGG. Máximo 5MB. | Should |
| RF-54 | Video explicativo de conceptos (F2). Adaptive bitrate streaming (HLS). Formatos: MP4, WebM. | Could |
| RF-55 | Alt text obligatorio en imágenes para accesibilidad (WCAG 2.1 AA). | Must |
| RF-56 | Lazy loading de imágenes en el cliente (Intersection Observer). Placeholder blur. | Must |

### 3.2 Modelo de Datos — PostgreSQL

```sql
-- Assets de media (1:N con items)
CREATE TABLE media_assets (
  id            UUID PRIMARY KEY,
  item_id       UUID NOT NULL REFERENCES items(id),
  type          TEXT NOT NULL CHECK (type IN ('image','audio','video')),
  url           TEXT NOT NULL,                     -- URL original (S3/R2)
  cdn_url       TEXT NOT NULL,                     -- URL CDN optimizada
  thumbnail_url TEXT NULL,                         -- para video (poster frame)
  file_size     INT NOT NULL,                      -- bytes
  mime_type     TEXT NOT NULL,
  width         INT NULL,                          -- px (image/video)
  height        INT NULL,
  duration_sec  NUMERIC(8,2) NULL,                 -- audio/video
  alt_text      TEXT NOT NULL,                     -- obligatorio para accesibilidad
  annotations   JSONB NULL,                        -- [{type: "roi", x: 0.3, y: 0.4, w: 0.2, h: 0.15, label: "lesión"}]
  display_order INT NOT NULL DEFAULT 0,
  created_by    UUID NOT NULL REFERENCES medical_contributors(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_media_assets_item ON media_assets (item_id, display_order);
```

### 3.3 API Contracts — Media

```yaml
POST /api/v1/media/upload
  summary: Médico sube media para un item. Presigned URL flow.
  request: { item_id: UUID, type: "image"|"audio"|"video", filename: string, mime_type: string, file_size: int }
  responses:
    201: { upload_url: string, media_asset_id: UUID, expires_in: 900 }
    413: FileTooLarge, 415: UnsupportedMediaType

POST /api/v1/media/{id}/confirm
  summary: Confirma que el upload al presigned URL completó
  request: { alt_text: string, annotations?: JSON }
  responses:
    200: { media_asset: MediaAsset, cdn_url: string }
    404: UploadNotFound

GET /api/v1/items/{id}/media
  responses: 200: { media: MediaAsset[] }

DELETE /api/v1/media/{id}
  responses: 204: NoContent, 403: NotAuthor
```

### 3.4 Escenarios BDD

```gherkin
Scenario: Médico añade imagen de radiografía a una pregunta
  Given un MedicalContributor con can_create=true
  When solicita upload (POST /media/upload) para una imagen de radiografía
  Then recibe una presigned URL para subir a S3/R2
  When confirma el upload con alt_text (POST /media/{id}/confirm)
  Then la imagen se procesa a WebP y se sirve via CDN
  And el item muestra la imagen con lazy loading y alt text accesible
```

---

## 4. NOTIFICACIONES

### 4.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-57 | Notificaciones push (Web Push API + Service Worker). Suscripción y des-suscripción. | Must |
| RF-58 | Email transaccional (welcome, reset password, resumen semanal, notificaciones críticas). | Must |
| RF-59 | In-app notifications (bell icon, lista, marcar como leído, bulk mark all). | Must |
| RF-60 | Notificaciones inteligentes que respetan fatiga (no enviar push si fatiga=red) y zona horaria (no enviar a las 3am). | Must |
| RF-61 | Preferencias de notificación por tipo y canal (push/email/in-app) configurables por usuario. | Must |
| RF-62 | Eventos: repasos vencidos, streak en peligro, respuesta en foro, nuevo badge, invitación a grupo, mensaje de mentor/buddy, resumen semanal, auto-mejora detectada. | Must |

### 4.2 Modelo de Datos — PostgreSQL

```sql
CREATE TABLE notifications (
  id         UUID PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id),
  type       TEXT NOT NULL CHECK (type IN (
    'review_due','streak_danger','streak_frozen','forum_reply','badge_earned',
    'group_invite','group_goal_progress','group_goal_completed','mentor_message',
    'weekly_summary','improvement_detected','record_broken','kudos_received',
    'session_started','payment_failed','subscription_renewed'
  )),
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  data       JSONB NULL,                           -- {item_id, thread_id, badge_id, group_id, delta: 0.15}
  read_at    TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user_unread ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;

CREATE TABLE notification_preferences (
  user_id        UUID PRIMARY KEY REFERENCES users(id),
  -- por tipo: {push: bool, email: bool, in_app: bool}
  review_due           JSONB NOT NULL DEFAULT '{"push":true,"email":false,"in_app":true}',
  streak_danger        JSONB NOT NULL DEFAULT '{"push":true,"email":false,"in_app":true}',
  forum_reply          JSONB NOT NULL DEFAULT '{"push":false,"email":false,"in_app":true}',
  badge_earned         JSONB NOT NULL DEFAULT '{"push":true,"email":false,"in_app":true}',
  group_invite         JSONB NOT NULL DEFAULT '{"push":true,"email":true,"in_app":true}',
  weekly_summary       JSONB NOT NULL DEFAULT '{"push":false,"email":true,"in_app":true}',
  improvement_detected JSONB NOT NULL DEFAULT '{"push":true,"email":false,"in_app":true}',
  record_broken        JSONB NOT NULL DEFAULT '{"push":true,"email":false,"in_app":true}',
  quiet_hours_start    TIME NULL,                  -- no push entre estas horas
  quiet_hours_end      TIME NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE push_subscriptions (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id),
  endpoint    TEXT NOT NULL,
  p256dh_key  TEXT NOT NULL,
  auth_key    TEXT NOT NULL,
  user_agent  TEXT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, endpoint)
);
```

### 4.3 API Contracts — Notificaciones

```yaml
GET /api/v1/notifications?unread_only=&cursor=&limit=
  responses: 200: { data: Notification[], unread_count: int, next_cursor: string|null }

POST /api/v1/notifications/{id}/read
  responses: 200: { read_at: ISO-8601 }

POST /api/v1/notifications/read-all
  responses: 200: { marked_read: int }

POST /api/v1/notifications/push/subscribe
  request: { endpoint: string, keys: { p256dh: string, auth: string } }
  responses: 201: { subscription_id: UUID }

DELETE /api/v1/notifications/push/{subscription_id}
  responses: 204: NoContent

GET /api/v1/notifications/preferences
  responses: 200: { preferences: NotificationPreferences }

PATCH /api/v1/notifications/preferences
  request: { [type]: { push: bool, email: bool, in_app: bool }, quiet_hours_start?: time, quiet_hours_end?: time }
  responses: 200: { preferences: NotificationPreferences }
```

---

## 5. ONBOARDING

### 5.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-63 | Wizard de registro multi-paso: nombre, email, fecha objetivo MIR, especialidad deseada, preferencias (daily limits, notificaciones, idioma). | Must |
| RF-64 | Assessment inicial: 20-30 items de especialidades variadas. Resultado alimenta `knowledge_states` como baseline. No punitivo — "conozcamos tu punto de partida". | Must |
| RF-65 | Calibración FSRS inicial: preguntas sobre experiencia previa de estudio (¿has usado Anki? ¿cuántas tarjetas/día?). Ajusta parámetros FSRS iniciales. | Should |
| RF-66 | Snapshot de baseline en `user_evolution_snapshots` tras onboarding — punto cero para auto-comparación. | Must |
| RF-67 | Tutorial interactivo de la interfaz (tour guiado de 3-4 pasos). | Should |

### 5.2 API Contracts — Onboarding

```yaml
POST /api/v1/onboarding/start
  responses: 201: { onboarding_id: UUID, assessment_items: ItemPublic[] }

POST /api/v1/onboarding/{id}/assessment/submit
  request: { responses: [{ item_id: UUID, selected_option: string, response_time_ms: int }] }
  responses:
    200:
      body:
        baseline:
          per_specialty: [ { specialty_id: UUID, code: string, p_mastery: number, status: "tracking" } ]
          overall_theta: number
        recommendations:
          [ { path_id: UUID, reason: string } ]
    422: IncompleteAssessment

POST /api/v1/onboarding/{id}/complete
  request: { preferences: { daily_new_limit?: int, daily_review_cap?: int, notification_prefs?: JSON } }
  responses: 200: { user: User, baseline_snapshot: { snapshot_id: UUID } }
```

### 5.3 Escenario BDD

```gherkin
Scenario: Onboarding completo con assessment inicial
  Given un nuevo usuario que completa registro
  When inicia onboarding (POST /onboarding/start)
  Then recibe 25 items de especialidades variadas
  When responde todas (POST /onboarding/{id}/assessment/submit)
  Then se calcula baseline p_mastery por especialidad
  And se persisten knowledge_states iniciales
  And se crea un snapshot de evolución (punto cero)
  And recibe recomendaciones de learning paths basadas en gaps
  And NO se le muestra ninguna nota punitiva — solo "¡Punto de partida establecido!"
```

---

## 6. BÚSQUEDA Y DISCOVERY

### 6.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-68 | Full-text search sobre items (stem, explanation, concept_tags) usando PostgreSQL `tsvector` + `ts_rank`. | Must |
| RF-69 | Full-text search sobre foros (title, body). | Should |
| RF-70 | Filtros: especialidad, dificultad (irt_b range), fuente, estado, tags, con media/sin media. | Must |
| RF-71 | Autocomplete en búsqueda (prefijo matching). | Should |
| RF-72 | Browse por especialidad con conteo de items disponibles. | Must |
| RF-73 | Learning paths recomendados en homepage. "Continúa donde lo dejaste". | Must |

### 6.2 Implementación — PostgreSQL Full-Text

```sql
-- Añadir a tabla items
ALTER TABLE items ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('spanish',
      coalesce(stem, '') || ' ' ||
      coalesce(explanation, '') || ' ' ||
      coalesce(array_to_string(concept_tags, ' '), '')
    )
  ) STORED;
CREATE INDEX idx_items_search ON items USING GIN (search_vector)
  WHERE status = 'validated' AND deleted_at IS NULL;
```

### 6.3 API Contracts — Search

```yaml
GET /api/v1/search?q=&specialty=&difficulty_min=&difficulty_max=&source=&has_media=&cursor=&limit=
  responses:
    200:
      body:
        data: ItemSearchResult[]
        next_cursor: string|null
        total: int
        facets: { specialties: [{code, count}], sources: [{source, count}] }

GET /api/v1/search/suggest?q=
  responses: 200: { suggestions: string[] }

GET /api/v1/browse/specialties
  responses: 200: { data: [{ specialty_id, code, name, item_count, mir_weight }] }

GET /api/v1/me/continue
  summary: "Continúa donde lo dejaste"
  responses: 200: { last_reviewed: ItemPublic, due_now: int, in_progress_paths: LearningPath[] }
```

---

## 7. PAGOS / BILLING

### 7.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-74 | Modelo freemium: Free (X tarjetas/día, 1 simulacro/semana, sin analytics avanzados), Premium (ilimitado, analytics, export), Pro (+mentoría, +grupos premium, contenido exclusivo). | Must |
| RF-75 | Integración Stripe: suscripciones mensuales/anuales, webhooks, facturas, historial billing. | Must |
| RF-76 | Códigos promocionales (descuento % o fijo, max_uses, expires_at). | Should |
| RF-77 | Becas: acceso gratuito verificado (estudiantes con necesidad, validación manual). | Should |
| RF-78 | Portal de cliente Stripe para gestión de suscripción (cambio de tier, cancelación, update card). | Should |

### 7.2 Modelo de Datos — PostgreSQL

```sql
CREATE TABLE subscription_tiers (
  id              UUID PRIMARY KEY,
  code            TEXT UNIQUE NOT NULL,            -- 'free','premium','pro'
  name            TEXT NOT NULL,
  price_monthly   NUMERIC(8,2) NOT NULL,           -- EUR
  price_annually  NUMERIC(8,2) NOT NULL,
  features        JSONB NOT NULL,                  -- {daily_review_cap: -1, simulacros_per_week: -1, analytics: true, ...}
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id                       UUID PRIMARY KEY,
  user_id                  UUID NOT NULL REFERENCES users(id),
  tier_code                TEXT NOT NULL,
  status                   TEXT NOT NULL CHECK (status IN ('active','past_due','cancelled','expired','trialing')),
  stripe_customer_id       TEXT NULL,
  stripe_subscription_id   TEXT NULL,
  current_period_start     TIMESTAMPTZ NULL,
  current_period_end       TIMESTAMPTZ NULL,
  cancel_at_period_end     BOOLEAN NOT NULL DEFAULT false,
  trial_end                TIMESTAMPTZ NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_subscriptions_user ON subscriptions (user_id) WHERE status IN ('active','trialing');

CREATE TABLE payments (
  id                       UUID PRIMARY KEY,
  user_id                  UUID NOT NULL REFERENCES users(id),
  subscription_id          UUID NULL REFERENCES subscriptions(id),
  amount                   NUMERIC(10,2) NOT NULL,
  currency                 TEXT NOT NULL DEFAULT 'EUR',
  stripe_payment_intent_id TEXT NULL,
  stripe_invoice_id        TEXT NULL,
  status                   TEXT NOT NULL CHECK (status IN ('pending','succeeded','failed','refunded')),
  invoice_url              TEXT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE promo_codes (
  id             UUID PRIMARY KEY,
  code           TEXT UNIQUE NOT NULL,
  discount_type  TEXT NOT NULL CHECK (discount_type IN ('percentage','fixed')),
  discount_value NUMERIC(8,2) NOT NULL,
  max_uses       INT NULL,                         -- NULL = ilimitado
  uses_count     INT NOT NULL DEFAULT 0,
  valid_from     TIMESTAMPTZ NOT NULL,
  valid_until    TIMESTAMPTZ NOT NULL,
  applies_to_tier TEXT NULL,                       -- restringir a un tier
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE scholarships (
  id            UUID PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES users(id),
  reason        TEXT NOT NULL,
  granted_by    UUID NOT NULL REFERENCES users(id), -- admin
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL
);
```

### 7.3 API Contracts — Billing

```yaml
POST /api/v1/billing/subscribe
  request: { tier_code: "premium"|"pro", billing_cycle: "monthly"|"annually", promo_code?: string }
  responses:
    200: { checkout_url: string }                   -- Stripe Checkout URL
    409: AlreadySubscribed
    422: InvalidPromoCode

POST /api/v1/billing/portal
  summary: URL del Stripe Customer Portal para gestionar suscripción
  responses: 200: { portal_url: string }

GET /api/v1/billing/subscription
  responses: 200: { subscription: Subscription, tier: Tier }

GET /api/v1/billing/history
  responses: 200: { data: Payment[], next_cursor: string|null }

POST /api/v1/billing/scholarship/apply
  request: { reason: string }
  responses: 201: { application_id: UUID, status: "pending" }

# Webhook Stripe (no autenticado con JWT, verifica signature)
POST /api/v1/webhooks/stripe
  headers: { Stripe-Signature: string }
  responses: 200: { received: true }
```

---

## 8. ANALYTICS PERSONAL

### 8.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-79 | Dashboard "Tu evolución": tiempo estudio total/semana/mes, heatmap de actividad, tendencia p_mastery por especialidad, θ a lo largo del tiempo. | Must |
| RF-80 | **Predicción de nota MIR estimada** basada en θ CAT + DKT + historial. Intervalo de confianza. "Si sigues este ritmo, proyección: X netas". | Must |
| RF-81 | Distribución de tiempo por especialidad (pie/bar chart). | Must |
| RF-82 | Accuracy rate, retention rate (FSRS), tiempo medio de respuesta. | Must |
| RF-83 | Reporte semanal automático (email + in-app): delta vs semana anterior. **No compara con cohorte.** | Should |
| RF-84 | Export CSV/PDF de progreso. | Should |
| RF-85 | Heatmap de actividad estilo GitHub contributions (días estudiados, intensidad por horas). | Should |

### 8.2 API Contracts — Analytics

```yaml
GET /api/v1/analytics/dashboard
  responses:
    200:
      body:
        study_time: { total_hours: number, this_week: number, this_month: number, best_week: number }
        heatmap: [ { date: ISO-8601-date, hours: number, intensity: 0-4 } ]
        mastery_trend: [ { specialty_code: string, history: [{date, p_mastery}], current: number, delta_vs_last_month: number } ]
        theta_history: [ { date, theta, theta_se, simulacro_id } ]
        mir_prediction:
          estimated_netas: int
          confidence_interval: [int, int]
          based_on: { simulacros: int, days_studying: int, avg_theta: number }
          trend: "improving" | "stable" | "declining"
        accuracy: { overall: number, by_specialty: [{code, accuracy}] }
        retention: { overall: number, cards_mature: int, cards_young: int }

GET /api/v1/analytics/export?format=csv|pdf
  responses: 200: { download_url: string, expires_in: 3600 }

GET /api/v1/analytics/weekly-report
  responses:
    200:
      body:
        period: { start: date, end: date }
        deltas:
          study_hours: { this_week: number, last_week: number, delta: number }
          avg_accuracy: { this_week: number, last_week: number, delta: number }
          avg_p_mastery: { this_week: number, last_week: number, delta: number }
          theta: { this_week: number, last_week: number, delta: number }
        highlights: string[]                        -- ["Mejoraste 15% en Nefrología", "Superaste tu récord de horas semanales"]
```

### 8.3 Escenario BDD

```gherkin
Scenario: Usuario ve su predicción de nota MIR
  Given un opositor con 5 simulacros completados y 60 días de estudio
  When consulta GET /analytics/dashboard
  Then ve estimated_netas con confidence_interval
  And ve trend="improving" basado en su curva de θ
  And la predicción incluye disclaimer "Estimación basada en tu progreso, no garantiza resultado"
```

---

## 9. LEARNING PATHS / ESTRUCTURA

### 9.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-86 | Learning paths por especialidad (ej: "Cardiología completa") con módulos secuenciales y prerrequisitos. | Must |
| RF-87 | Milestones dentro de cada path. Progreso visual (porcentaje, módulos completados). | Must |
| RF-88 | Study plan semanal/mensual generado por DKT+FSRS que integra paths con repasos. | Should |
| RF-89 | Recomendación de path basada en gaps de DKT tras onboarding. | Must |

### 9.2 Modelo de Datos — PostgreSQL

```sql
CREATE TABLE learning_paths (
  id            UUID PRIMARY KEY,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL,
  specialty_id  UUID NULL REFERENCES specialties(id),
  difficulty    TEXT NOT NULL CHECK (difficulty IN ('beginner','intermediate','advanced')),
  total_items   INT NOT NULL DEFAULT 0,
  estimated_hours NUMERIC(6,2) NULL,
  is_published  BOOLEAN NOT NULL DEFAULT false,
  created_by    UUID NOT NULL REFERENCES medical_contributors(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE learning_path_modules (
  id                       UUID PRIMARY KEY,
  path_id                  UUID NOT NULL REFERENCES learning_paths(id),
  title                    TEXT NOT NULL,
  description              TEXT NULL,
  display_order            INT NOT NULL,
  prerequisite_module_id   UUID NULL REFERENCES learning_path_modules(id),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_path_modules_order ON learning_path_modules (path_id, display_order);

CREATE TABLE learning_path_items (
  module_id    UUID NOT NULL REFERENCES learning_path_modules(id),
  item_id      UUID NOT NULL REFERENCES items(id),
  display_order INT NOT NULL,
  PRIMARY KEY (module_id, item_id)
);

CREATE TABLE user_path_progress (
  user_id             UUID NOT NULL REFERENCES users(id),
  path_id             UUID NOT NULL REFERENCES learning_paths(id),
  current_module_id   UUID NULL REFERENCES learning_path_modules(id),
  completed_modules   INT NOT NULL DEFAULT 0,
  total_items_done    INT NOT NULL DEFAULT 0,
  started_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at        TIMESTAMPTZ NULL,
  PRIMARY KEY (user_id, path_id)
);
```

### 9.3 API Contracts — Paths

```yaml
GET /api/v1/paths?specialty=&difficulty=&cursor=&limit=
  responses: 200: { data: LearningPath[], next_cursor: string|null }

GET /api/v1/paths/{id}
  responses: 200: { path: LearningPathDetail, modules: Module[] }

POST /api/v1/paths/{id}/enroll
  responses: 201: { progress: UserPathProgress }, 409: AlreadyEnrolled

GET /api/v1/me/paths
  responses: 200: { data: UserPathProgress[], next_module_items: ItemPublic[] }

GET /api/v1/me/study-plan
  summary: Plan semanal generado por DKT+FSRS
  responses:
    200:
      body:
        week_start: date
        week_end: date
        days: [
          { date, reviews_due: int, new_items: int, path_items: [{path_id, module_id, item_id}], estimated_hours: number }
        ]
        focus_specialties: [ { code, reason: "DKT gap detected" } ]
```

---

## 10. RECOMENDACIÓN ENGINE

### 10.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-90 | "Qué estudiar después" — recomendación híbrida: content-based (concept_tags, specialty) + collaborative filtering + DKT gaps. | Should |
| RF-91 | Items relacionados (por concept_tags y specialty). "Otros que estudiaron X también estudiaron Y" (collaborative filtering sin exponer quién). | Should |
| RF-92 | Path personalizado basado en DKT gaps. | Should |

### 10.2 API Contracts — Recomendaciones

```yaml
GET /api/v1/recommendations/next
  responses:
    200:
      body:
        items: [ { item_id: UUID, reason: "DKT gap in Nefrología"|"Related to what you studied"|"Trending in your path", score: number } ]
        paths: [ { path_id: UUID, reason: string } ]

GET /api/v1/items/{id}/related
  responses: 200: { data: ItemSummary[], reasons: string[] }
```

---

## 11. AUTH AVANZADA

### 11.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-93 | Social login: Google OAuth 2.0, Apple Sign In. | Must |
| RF-94 | Magic link (passwordless email). | Should |
| RF-95 | Reset password (token con expiración 1h). | Must |
| RF-96 | Verificación de email (token). | Must |
| RF-97 | MFA TOTP (Google Authenticator, Authy). Opt-in. | Should |
| RF-98 | Gestión de sesiones/dispositivos: listar, revocar. | Should |
| RF-99 | Delete account (GDPR): soft-delete + purga programada de datos sensibles. | Must |

### 11.2 Cambios a modelo existente

```sql
-- Añadir a users
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ NULL;
ALTER TABLE users ADD COLUMN mfa_secret TEXT NULL;              -- TOTP secret (encrypted)
ALTER TABLE users ADD COLUMN oauth_provider TEXT NULL CHECK (oauth_provider IN ('google','apple'));
ALTER TABLE users ADD COLUMN oauth_subject TEXT NULL;           -- ID del provider

-- Tokens (reset password, email verification, magic link)
CREATE TABLE auth_tokens (
  id         UUID PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id),
  type       TEXT NOT NULL CHECK (type IN ('password_reset','email_verification','magic_link')),
  token_hash TEXT NOT NULL,                          -- hash del token (no se guarda en claro)
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_auth_tokens_hash ON auth_tokens (token_hash) WHERE used_at IS NULL;

-- Sesiones/dispositivos
CREATE TABLE user_sessions (
  id           UUID PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id),
  refresh_token_hash TEXT NOT NULL,
  user_agent   TEXT NULL,
  ip_address   INET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at   TIMESTAMPTZ NULL
);
CREATE INDEX idx_sessions_user_active ON user_sessions (user_id) WHERE revoked_at IS NULL;
```

### 11.3 API Contracts — Auth extendido

```yaml
POST /api/v1/auth/oauth/google
  request: { id_token: string }
  responses: 200: { access_token, refresh_token, expires_in }, 201: { ... } (nuevo usuario)

POST /api/v1/auth/oauth/apple
  request: { identity_token: string, authorization_code: string }
  responses: 200: { access_token, refresh_token, expires_in }, 201: { ... }

POST /api/v1/auth/magic-link
  request: { email: string }
  responses: 200: { sent: true }                     -- siempre 200 para no revelar si email existe

POST /api/v1/auth/magic-link/verify
  request: { token: string }
  responses: 200: { access_token, refresh_token }, 401: InvalidOrExpiredToken

POST /api/v1/auth/password/reset-request
  request: { email: string }
  responses: 200: { sent: true }

POST /api/v1/auth/password/reset
  request: { token: string, new_password: string(>=10) }
  responses: 200: { reset: true }, 401: InvalidOrExpiredToken

POST /api/v1/auth/email/verify
  request: { token: string }
  responses: 200: { verified: true }

POST /api/v1/auth/mfa/setup
  responses: 200: { qr_code_uri: string, backup_codes: string[] }

POST /api/v1/auth/mfa/verify
  request: { code: string }
  responses: 200: { mfa_enabled: true }, 401: InvalidCode

GET /api/v1/me/sessions
  responses: 200: { data: SessionInfo[] }

DELETE /api/v1/me/sessions/{id}
  responses: 204: NoContent

DELETE /api/v1/me/account
  request: { password: string, confirm: "DELETE" }   -- doble confirmación
  responses: 202: { deletion_scheduled_at: ISO-8601 } -- purga tras 30 días
```

---

## 12. AUTHORING DE CONTENIDO

### 12.1 Requisitos Funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-100 | Rich text editor WYSIWYG para stem y explanation. Soporte LaTeX para fórmulas (KaTeX). | Must |
| RF-101 | Insertar imágenes/audio/video desde el editor (flujo presigned URL). | Must |
| RF-102 | Plantillas de preguntas MIR: caso clínico, pregunta directa, interpretación de imagen, audio auscultación. | Must |
| RF-103 | Bulk import de exámenes MIR oficiales (JSON/CSV structured). Parser de PDFs. | Should |
| RF-104 | Workflow de revisión extendido: `draft → pending_review → in_review → validated → published` (o `rejected`). | Must |
| RF-105 | Múltiples revisores con comentarios de revisión inline. | Should |
| RF-106 | Versionado de items: cada edición crea una versión, historial navegable. | Should |

### 12.2 Modelo de Datos — PostgreSQL

```sql
-- Versionado de items
CREATE TABLE item_versions (
  id          UUID PRIMARY KEY,
  item_id     UUID NOT NULL REFERENCES items(id),
  version     INT NOT NULL,
  snapshot    JSONB NOT NULL,                        -- snapshot completo del item en esa versión
  edited_by   UUID NOT NULL REFERENCES medical_contributors(id),
  edit_reason TEXT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (item_id, version)
);
CREATE INDEX idx_item_versions_item ON item_versions (item_id, version DESC);

-- Comentarios de revisión
CREATE TABLE item_review_comments (
  id          UUID PRIMARY KEY,
  item_id     UUID NOT NULL REFERENCES items(id),
  reviewer_id UUID NOT NULL REFERENCES medical_contributors(id),
  body        TEXT NOT NULL,
  field       TEXT NULL,                             -- si el comentario es sobre un campo específico
  resolved    BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bulk import jobs
CREATE TABLE import_jobs (
  id            UUID PRIMARY KEY,
  filename      TEXT NOT NULL,
  source        TEXT NOT NULL CHECK (source IN ('official_exam_json','official_exam_pdf','csv')),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','partial')),
  total_items   INT NOT NULL DEFAULT 0,
  imported_items INT NOT NULL DEFAULT 0,
  failed_items  INT NOT NULL DEFAULT 0,
  error_log     JSONB NULL,                          -- [{row: 5, error: "missing correct_option"}]
  created_by    UUID NOT NULL REFERENCES medical_contributors(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at  TIMESTAMPTZ NULL
);
```

### 12.3 API Contracts — Authoring

```yaml
POST /api/v1/items/create
  summary: Crear item con editor rico (incluye media via /media/upload)
  request:
    body:
      stem: string, options: [{key, text}](3..5), correct_option: string,
      explanation: string, specialty_id: UUID, concept_tags: string[],
      source: "official_exam"|"ugc", source_ref: string,
      template?: "clinical_case"|"direct_question"|"image_interpretation"|"audio_auscultation",
      media_asset_ids?: UUID[]
  responses: 201: { item_id: UUID, status: "pending_review" }

POST /api/v1/items/bulk-import
  request: { source: "official_exam_json"|"csv", file_url: string }
  responses: 202: { import_job_id: UUID }

GET /api/v1/import-jobs/{id}
  responses: 200: { job: ImportJob }

GET /api/v1/items/{id}/versions
  responses: 200: { data: ItemVersion[] }

POST /api/v1/items/{id}/review-comment
  request: { body: string, field?: string }
  responses: 201: { comment_id: UUID }

POST /api/v1/items/{id}/review-comment/{comment_id}/resolve
  responses: 200: { resolved: true }
```

---

## Resumen de RFs añadidos (RF-26 a RF-106)

| Rango | Categoría | Count |
|-------|-----------|-------|
| RF-26 a RF-36 | Multiusuario / Social | 11 |
| RF-37 a RF-48 | Gamificación social positiva | 12 |
| RF-49 a RF-56 | Media rico | 8 |
| RF-57 a RF-62 | Notificaciones | 6 |
| RF-63 a RF-67 | Onboarding | 5 |
| RF-68 a RF-73 | Búsqueda y discovery | 6 |
| RF-74 a RF-78 | Pagos / Billing | 5 |
| RF-79 to RF-85 | Analytics personal | 7 |
| RF-86 to RF-89 | Learning paths | 4 |
| RF-90 to RF-92 | Recomendación engine | 3 |
| RF-93 to RF-99 | Auth avanzada | 7 |
| RF-100 to RF-106 | Authoring de contenido | 7 |
| **Total** | | **81 RFs nuevos** |

## Modelos de datos nuevos

### PostgreSQL (18 tablas nuevas)
`study_groups`, `group_memberships`, `group_goals`, `group_messages`, `mentorships`, `mentorship_sessions`, `forum_threads`, `forum_replies`, `forum_reply_votes`, `badges`, `user_badges`, `user_xp`, `xp_log`, `user_streaks`, `user_records`, `user_kudos`, `user_profiles`, `user_evolution_snapshots`, `media_assets`, `notifications`, `notification_preferences`, `push_subscriptions`, `subscription_tiers`, `subscriptions`, `payments`, `promo_codes`, `scholarships`, `learning_paths`, `learning_path_modules`, `learning_path_items`, `user_path_progress`, `auth_tokens`, `user_sessions`, `item_versions`, `item_review_comments`, `import_jobs`

### MongoDB (2 collections)
`collaborative_sessions` (sesiones tiempo real), `presence` (heartbeats con TTL)

## Cambios a tablas existentes (Spec v1)
- `users`: + `email_verified_at`, `mfa_secret`, `oauth_provider`, `oauth_subject`
- `items`: + `search_vector` (tsvector generated column para full-text search)

## Orden de migraciones (Alembic — extensión)

```
[... migraciones v1 ...]
→ badges → user_xp → xp_log → user_streaks → user_records → user_kudos
→ user_profiles → user_evolution_snapshots
→ study_groups → group_memberships → group_goals → group_messages
→ mentorships → mentorship_sessions
→ forum_threads → forum_replies → forum_reply_votes
→ media_assets
→ notifications → notification_preferences → push_subscriptions
→ subscription_tiers → subscriptions → payments → promo_codes → scholarships
→ learning_paths → learning_path_modules → learning_path_items → user_path_progress
→ auth_tokens → user_sessions
→ item_versions → item_review_comments → import_jobs
→ ALTER users (email_verified_at, mfa_secret, oauth_provider, oauth_subject)
→ ALTER items (search_vector + GIN index)
```
