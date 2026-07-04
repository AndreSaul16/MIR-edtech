-- ============================================================================
-- 1. EXTENSIONES REQUERIDAS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "citext";
CREATE EXTENSION IF NOT EXISTS "timescaledb" CASCADE;

-- ============================================================================
-- 2. TABLAS BASE Y TAXONOMÍA
-- ============================================================================

-- Tabla de Especialidades / Conceptos Médicos (Jerárquica)
CREATE TABLE IF NOT EXISTS specialties (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL, -- CARD, NEFRO, NEUM, etc.
    name TEXT NOT NULL,
    parent_id UUID REFERENCES specialties(id) ON DELETE SET NULL, -- Self-ref para jerarquía de conceptos
    mir_weight NUMERIC(5, 2) DEFAULT 0.00, -- Peso histórico en el examen MIR
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tabla de Usuarios
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email CITEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, -- argon2id
    display_name TEXT NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'student', -- student | contributor | admin
    exam_target_date DATE, -- Fecha objetivo MIR
    daily_new_limit INT NOT NULL DEFAULT 20 CHECK (daily_new_limit BETWEEN 0 AND 200),
    daily_review_cap INT NOT NULL DEFAULT 200 CHECK (daily_review_cap BETWEEN 0 AND 1000),
    fsrs_params JSONB, -- w0..18 weights (NULL = defaults globales)
    desired_retention NUMERIC(3, 2) NOT NULL DEFAULT 0.90 CHECK (desired_retention BETWEEN 0.70 AND 0.97),
    timezone TEXT NOT NULL DEFAULT 'Europe/Madrid',
    consent_gdpr_at TIMESTAMPTZ, -- Consentimiento datos de salud
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ -- Soft delete
);

-- Tabla de Colaboradores Médicos (Perfiles de validación)
CREATE TABLE IF NOT EXISTS medical_contributors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collegiate_number TEXT NOT NULL, -- Nº de colegiado verificado
    specialties TEXT[] NOT NULL, -- Especialidades acreditadas
    verified_at TIMESTAMPTZ, -- NULL = pendiente verificación
    can_create BOOLEAN NOT NULL DEFAULT TRUE,
    can_validate BOOLEAN NOT NULL DEFAULT FALSE, -- Requiere acreditación extra
    reputation_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. BANCO DE PREGUNTAS Y CALIBRACIÓN IRT
-- ============================================================================

-- Tabla de Preguntas (Items)
CREATE TABLE IF NOT EXISTS items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    stem TEXT NOT NULL, -- Enunciado de la pregunta
    options JSONB NOT NULL, -- Array de 3-5 opciones: [{"key": "A", "text": "..."}]
    correct_option VARCHAR(10) NOT NULL, -- Key de la opción correcta
    explanation TEXT, -- Justificación con fuente
    specialty_id UUID NOT NULL REFERENCES specialties(id) ON DELETE RESTRICT,
    concept_tags TEXT[] NOT NULL DEFAULT '{}',
    source VARCHAR(50) NOT NULL DEFAULT 'official_exam', -- official_exam | ugc
    source_ref TEXT, -- MIR 2023 P145 | DOI | URL
    created_by UUID REFERENCES medical_contributors(id) ON DELETE SET NULL, -- Obligatorio si ugc
    validated_by UUID REFERENCES medical_contributors(id) ON DELETE SET NULL, -- Obligatorio si status = validated
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- draft | pending_review | validated | retired
    
    -- Parámetros IRT (Modelo 4PL)
    irt_a NUMERIC(6, 4) NOT NULL DEFAULT 1.0000, -- Discriminación (>0)
    irt_b NUMERIC(6, 4) NOT NULL DEFAULT 0.0000, -- Dificultad (escala logit)
    irt_c NUMERIC(4, 3) NOT NULL DEFAULT 0.200, -- Pseudoadivinación [0,1]
    irt_d NUMERIC(4, 3) NOT NULL DEFAULT 1.000, -- Inatención [0,1]
    irt_se_b NUMERIC(6, 4), -- Error estándar de dificultad
    calibration_status VARCHAR(50) NOT NULL DEFAULT 'uncalibrated', -- uncalibrated | provisional | calibrated | drift
    calibration_n INT NOT NULL DEFAULT 0, -- Nº respuestas usadas en última calibración
    needs_review BOOLEAN NOT NULL DEFAULT FALSE, -- Drift detectado -> re-revisión médica
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ -- Soft delete
);

-- Tabla de Historial de Calibración de Ítems (IRT Versioning)
CREATE TABLE IF NOT EXISTS item_calibration_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    irt_a NUMERIC(6, 4) NOT NULL,
    irt_b NUMERIC(6, 4) NOT NULL,
    irt_c NUMERIC(4, 3) NOT NULL,
    irt_d NUMERIC(4, 3) NOT NULL,
    se_b NUMERIC(6, 4),
    n_responses INT NOT NULL,
    method VARCHAR(50) NOT NULL, -- MMLE | EM | manual
    fit_rmsea NUMERIC(5, 4), -- Bondad de ajuste
    calibrated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. FSRS-5 (Repaso Espaciado)
-- ============================================================================

-- Tabla de Tarjetas FSRS (Estado de repaso por ítem)
CREATE TABLE IF NOT EXISTS cards (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    state VARCHAR(50) NOT NULL DEFAULT 'New', -- New | Learning | Review | Relearning
    stability NUMERIC(8, 4), -- Estabilidad de memoria FSRS
    difficulty NUMERIC(6, 4), -- Dificultad FSRS
    due TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- Próxima revisión programada
    last_review TIMESTAMPTZ,
    reps INT NOT NULL DEFAULT 0, -- Contador de repasos
    lapses INT NOT NULL DEFAULT 0, -- Contador de olvidos
    PRIMARY KEY (user_id, item_id)
);

-- Tabla de Historial de Repasos (Inmutable para re-entrenamiento FSRS)
CREATE TABLE IF NOT EXISTS review_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    rating SMALLINT NOT NULL, -- 1 Again | 2 Hard | 3 Good | 4 Easy
    state_before VARCHAR(50) NOT NULL,
    state_after VARCHAR(50) NOT NULL,
    stability NUMERIC(8, 4) NOT NULL,
    difficulty NUMERIC(6, 4) NOT NULL,
    elapsed_days NUMERIC(8, 4) NOT NULL,
    scheduled_days NUMERIC(8, 4) NOT NULL,
    reviewed_at TIMESTAMPTZ NOT NULL, -- client_ts offline-safe
    due_after TIMESTAMPTZ NOT NULL, -- next_due calculado
    idempotency_key UUID NOT NULL,
    CONSTRAINT uk_review_logs_idempotency UNIQUE (user_id, idempotency_key)
);

-- ============================================================================
-- 5. CAT / IRT (Simulacros Adaptativos)
-- ============================================================================

-- Tabla de Simulacros Adaptativos
CREATE TABLE IF NOT EXISTS simulacros (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'in_progress', -- in_progress | completed | abandoned
    theta NUMERIC(5, 4) NOT NULL DEFAULT 0.0000, -- Habilidad latente estimada (-4 a +4)
    theta_se NUMERIC(5, 4) NOT NULL DEFAULT 1.0000, -- Error estándar de theta
    estimator VARCHAR(50) NOT NULL DEFAULT 'EAP', -- EAP | MLE | MAP
    selector VARCHAR(50) NOT NULL DEFAULT 'max_info', -- max_info | randomesque
    administered_items JSONB NOT NULL DEFAULT '[]'::jsonb, -- Historial: [{item_id, response, theta_after, se_after}]
    item_count INT NOT NULL DEFAULT 0,
    min_items INT NOT NULL DEFAULT 10,
    max_items INT NOT NULL DEFAULT 40,
    se_threshold NUMERIC(4, 3) NOT NULL DEFAULT 0.300,
    content_quota JSONB NOT NULL DEFAULT '{}'::jsonb, -- Cuotas especialidad: {"CARD": 0.15, ...}
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- ============================================================================
-- 6. DKT-lite (Seguimiento de Conocimiento)
-- ============================================================================

-- Tabla de Estados de Conocimiento (Mapeo de dominio del temario)
CREATE TABLE IF NOT EXISTS knowledge_states (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    specialty_id UUID NOT NULL REFERENCES specialties(id) ON DELETE CASCADE,
    p_mastery NUMERIC(5, 4) NOT NULL DEFAULT 0.0000 CHECK (p_mastery BETWEEN 0.0000 AND 1.0000), -- Probabilidad de dominio
    observations INT NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'insufficient_data', -- insufficient_data | tracking
    model_version VARCHAR(50) NOT NULL DEFAULT 'bkt-v1', -- bkt-v1 | dkt-neural-v1
    trend NUMERIC(5, 4) NOT NULL DEFAULT 0.0000, -- delta p_mastery últimas N obs
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, specialty_id)
);

-- ============================================================================
-- 7. TABLAS DE SERIES TEMPORALES (TimescaleDB Hypertables)
-- ============================================================================

-- Tabla de Respuestas (Fuente de verdad analítica)
CREATE TABLE IF NOT EXISTS responses (
    id UUID NOT NULL, -- UUID v7 (ordenable temporalmente)
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    selected_option VARCHAR(10), -- NULL = sin respuesta/timeout
    is_correct BOOLEAN NOT NULL,
    response_time_ms INT NOT NULL CHECK (response_time_ms >= 0),
    context VARCHAR(50) NOT NULL DEFAULT 'practice', -- review | simulacro | practice
    simulacro_id UUID REFERENCES simulacros(id) ON DELETE SET NULL, -- Solo si context = simulacro
    theta_at_response NUMERIC(5, 4), -- θ del usuario en ese instante (CAT)
    client_ts TIMESTAMPTZ NOT NULL, -- Timestamp del dispositivo (offline-safe)
    server_ts TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- Partición de hypertable
    idempotency_key UUID NOT NULL,
    PRIMARY KEY (id, server_ts) -- Clave primaria compuesta necesaria para hypertables
);

-- Convertir responses en hypertable particionada por server_ts (intervalo de 7 días)
SELECT create_hypertable('responses', 'server_ts', chunk_time_interval => INTERVAL '7 days', if_not_exists => TRUE);

-- Tabla de Telemetría de Fatiga Cognitiva
CREATE TABLE IF NOT EXISTS fatigue_signals (
    id UUID NOT NULL DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    window_start TIMESTAMPTZ NOT NULL,
    window_end TIMESTAMPTZ NOT NULL,
    median_cadence_ms INT, -- Mediana tiempo de respuesta
    mature_error_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.0000, -- % fallos en tarjetas estables
    consecutive_min INT NOT NULL DEFAULT 0, -- Minutos seguidos de estudio
    night_session BOOLEAN NOT NULL DEFAULT FALSE, -- Actividad 02:00-05:00 local
    level VARCHAR(20) NOT NULL DEFAULT 'green', -- green | amber | red
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- Partición de hypertable
    PRIMARY KEY (id, computed_at)
);

-- Convertir fatigue_signals en hypertable particionada por computed_at (intervalo de 7 días)
SELECT create_hypertable('fatigue_signals', 'computed_at', chunk_time_interval => INTERVAL '7 days', if_not_exists => TRUE);

-- ============================================================================
-- 8. ÍNDICES AVANZADOS Y OPTIMIZACIONES
-- ============================================================================

-- Ítems activos calibrados para selección adaptativa CAT
CREATE INDEX IF NOT EXISTS idx_items_active_calibrated
  ON items (specialty_id, irt_b)
  WHERE status = 'validated'
    AND calibration_status = 'calibrated'
    AND deleted_at IS NULL;

-- Tarjetas vencidas para el plan diario FSRS
CREATE INDEX IF NOT EXISTS idx_cards_due
  ON cards (user_id, due)
  WHERE state <> 'New';

-- Idempotencia de respuestas
CREATE UNIQUE INDEX IF NOT EXISTS uk_responses_idempotency
  ON responses (user_id, idempotency_key, server_ts);

-- Índices de búsqueda y ordenación temporal en hypertables
CREATE INDEX IF NOT EXISTS idx_responses_user_item ON responses (user_id, item_id, server_ts DESC);
CREATE INDEX IF NOT EXISTS idx_fatigue_user_computed ON fatigue_signals (user_id, computed_at DESC);
