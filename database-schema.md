# MIR EdTech — Contrato de Datos (Database Schema)

> Diagrama ER del MVP v1. Generado en fase SDD-Spec.
> Stack: PostgreSQL 16 + TimescaleDB (hypertables marcadas con 🕐)

```mermaid
---
title: MIR EdTech — Database Schema (MVP v1)
---
erDiagram
    %% ═══════════════════════════════════════════
    %% NÚCLEO DE USUARIOS
    %% ═══════════════════════════════════════════

    users {
        UUID id PK "UUID v7 — ordenable temporalmente"
        CITEXT email UK "Unique, case-insensitive"
        TEXT password_hash "argon2id"
        TEXT display_name
        TEXT role "student | contributor | admin"
        DATE exam_target_date "Fecha objetivo MIR (nullable)"
        INT daily_new_limit "Default 20, 0-200"
        INT daily_review_cap "Default 200, 0-1000"
        JSONB fsrs_params "w0..18 — NULL = defaults globales"
        NUMERIC desired_retention "0.70-0.97, default 0.90"
        TEXT timezone "Default Europe/Madrid"
        TIMESTAMPTZ consent_gdpr_at "Consentimiento datos salud (nullable)"
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at "Soft delete"
    }

    medical_contributors {
        UUID id PK
        UUID user_id FK "Unique → users.id"
        TEXT collegiate_number "Nº de colegiado (verificado)"
        TEXT_ARRAY specialties "Especialidades acreditadas"
        TIMESTAMPTZ verified_at "NULL = pendiente verificación"
        BOOLEAN can_create "Default true"
        BOOLEAN can_validate "Default false — requiere acreditación extra"
        NUMERIC reputation_score "Default 0"
        TIMESTAMPTZ created_at
    }

    %% ═══════════════════════════════════════════
    %% TAXONOMÍA
    %% ═══════════════════════════════════════════

    specialties {
        UUID id PK
        TEXT code UK "CARD, NEFRO, NEUM, etc."
        TEXT name
        UUID parent_id FK "Self-ref — jerarquía concepto < especialidad"
        NUMERIC mir_weight "Peso histórico en examen MIR"
        TIMESTAMPTZ created_at
    }

    %% ═══════════════════════════════════════════
    %% BANCO DE PREGUNTAS + CALIBRACIÓN IRT
    %% ═══════════════════════════════════════════

    items {
        UUID id PK
        TEXT stem "Enunciado de la pregunta"
        JSONB options "Array 3-5 opciones: [{key, text}]"
        TEXT correct_option "Key de la opción correcta"
        TEXT explanation "Justificación con fuente"
        UUID specialty_id FK "→ specialties.id"
        TEXT_ARRAY concept_tags "Tags de concepto"

        TEXT source "official_exam | ugc"
        TEXT source_ref "MIR 2023 P145 | DOI | URL"
        UUID created_by FK "→ medical_contributors.id (obligatorio si ugc)"
        UUID validated_by FK "→ medical_contributors.id (obligatorio si validated)"
        TEXT status "draft | pending_review | validated | retired"

        NUMERIC irt_a "Discriminación (>0)"
        NUMERIC irt_b "Dificultad (escala logit)"
        NUMERIC irt_c "Adivinación — asintota inferior [0,1] default 0.20"
        NUMERIC irt_d "Asintota superior [0,1] default 1.00"
        NUMERIC irt_se_b "Error estándar de dificultad"
        TEXT calibration_status "uncalibrated | provisional | calibrated | drift"
        INT calibration_n "Nº respuestas usadas en última calibración"
        BOOLEAN needs_review "Drift detectado → re-revisión médica"

        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
    }

    item_calibration_history {
        UUID id PK
        UUID item_id FK "→ items.id"
        NUMERIC irt_a
        NUMERIC irt_b
        NUMERIC irt_c
        NUMERIC irt_d
        NUMERIC se_b
        INT n_responses
        TEXT method "MMLE | EM | manual"
        NUMERIC fit_rmsea "Bondad de ajuste del ítem"
        TIMESTAMPTZ calibrated_at
    }

    %% ═══════════════════════════════════════════
    %% FSRS-5 — Spaced Repetition
    %% ═══════════════════════════════════════════

    cards {
        UUID user_id PK "Composite PK → users.id"
        UUID item_id PK "Composite PK → items.id"
        TEXT state "New | Learning | Review | Relearning"
        NUMERIC stability "Estabilidad de memoria (nullable)"
        NUMERIC difficulty "Dificultad FSRS (nullable)"
        TIMESTAMPTZ due "Próxima revisión programada"
        TIMESTAMPTZ last_review
        INT reps "Contador de repasos"
        INT lapses "Contador de olvidos"
    }

    review_logs {
        UUID id PK
        UUID user_id FK "→ users.id"
        UUID item_id FK "→ items.id"
        SMALLINT rating "1 Again | 2 Hard | 3 Good | 4 Easy"
        TEXT state_before "New | Learning | Review | Relearning"
        TEXT state_after
        NUMERIC stability "Post-repaso"
        NUMERIC difficulty "Post-repaso"
        NUMERIC elapsed_days "Días desde última revisión"
        NUMERIC scheduled_days "Intervalo programado"
        TIMESTAMPTZ reviewed_at "client_ts — offline-safe"
        TIMESTAMPTZ due_after "next_due calculado"
        UUID idempotency_key UK "Unique (user_id, idempotency_key)"
    }

    %% ═══════════════════════════════════════════
    %% CAT / IRT — Simulacros Adaptativos
    %% ═══════════════════════════════════════════

    simulacros {
        UUID id PK
        UUID user_id FK "→ users.id"
        TEXT status "in_progress | completed | abandoned"
        NUMERIC theta "Habilidad latente estimada (logit, -4 a +4)"
        NUMERIC theta_se "Error estándar de θ"
        TEXT estimator "EAP | MLE | MAP"
        TEXT selector "max_info | randomesque"
        JSONB administered_items "Historial: [{item_id, response, theta_after, se_after}]"
        INT item_count
        INT min_items "Default 10"
        INT max_items "Default 40"
        NUMERIC se_threshold "Default 0.30"
        JSONB content_quota "Cuotas por especialidad: {CARD: 0.15, ...}"
        TIMESTAMPTZ started_at
        TIMESTAMPTZ completed_at
    }

    %% ═══════════════════════════════════════════
    %% DKT-lite — Knowledge Tracing
    %% ═══════════════════════════════════════════

    knowledge_states {
        UUID user_id PK "Composite PK → users.id"
        UUID specialty_id PK "Composite PK → specialties.id"
        NUMERIC p_mastery "Probabilidad de dominio [0,1]"
        INT observations "Nº de respuestas acumuladas"
        TEXT status "insufficient_data | tracking"
        TEXT model_version "bkt-v1 | dkt-neural-v1"
        NUMERIC trend "Δ p_mastery últimas N observaciones"
        TIMESTAMPTZ updated_at
    }

    %% ═══════════════════════════════════════════
    %% RESPUESTAS — Fuente de verdad analítica
    %% 🕐 TimescaleDB hypertable (particionada por server_ts)
    %% ═══════════════════════════════════════════

    responses {
        UUID id PK
        UUID user_id FK "→ users.id"
        UUID item_id FK "→ items.id"
        TEXT selected_option "NULL = sin respuesta/timeout"
        BOOLEAN is_correct
        INT response_time_ms ">= 0"
        TEXT context "review | simulacro | practice"
        UUID simulacro_id FK "→ simulacros.id (nullable, solo si context=simulacro)"
        NUMERIC theta_at_response "θ del usuario en ese instante (CAT)"
        TIMESTAMPTZ client_ts "Timestamp del dispositivo (offline)"
        TIMESTAMPTZ server_ts "Default now() — partición hypertable"
        UUID idempotency_key UK "Unique (user_id, idempotency_key)"
    }

    %% ═══════════════════════════════════════════
    %% FATIGA — Telemetría pasiva
    %% 🕐 TimescaleDB hypertable (particionada por computed_at)
    %% ═══════════════════════════════════════════

    fatigue_signals {
        UUID id PK
        UUID user_id FK "→ users.id"
        TIMESTAMPTZ window_start
        TIMESTAMPTZ window_end
        INT median_cadence_ms "Mediana tiempo de respuesta (nullable)"
        NUMERIC mature_error_rate "% fallos en tarjetas maduras (stability>21d)"
        BOOLEAN night_session "Actividad 02:00-05:00 local"
        INT consecutive_min "Minutos seguidos de estudio"
        TEXT level "green | amber | red"
        TIMESTAMPTZ computed_at "Partición hypertable"
    }

    %% ═══════════════════════════════════════════
    %% RELACIONES
    %% ═══════════════════════════════════════════

    users ||--|| medical_contributors : "1:1 perfil validador"
    users ||--o{ cards : "tiene estado FSRS por ítem"
    users ||--o{ review_logs : "genera logs de repaso"
    users ||--o{ responses : "responde ítems"
    users ||--o{ knowledge_states : "tiene estado de conocimiento"
    users ||--o{ simulacros : "realiza simulacros"
    users ||--o{ fatigue_signals : "emite telemetría"

    specialties ||--o{ specialties : "parent: jerarquía concepto↔especialidad"
    specialties ||--o{ items : "clasifica preguntas"
    specialties ||--o{ knowledge_states : "diagnóstico por especialidad"

    items ||--o{ cards : "aparece en estado FSRS de usuarios"
    items ||--o{ review_logs : "recibe repasos"
    items ||--o{ responses : "recibe respuestas"
    items ||--o{ item_calibration_history : "versiona calibración IRT"
    items }o--|| medical_contributors : "created_by (si ugc)"
    items }o--|| medical_contributors : "validated_by (si validated)"

    simulacros ||--o{ responses : "respuestas dentro del simulacro"
    simulacros }o--|| users : "pertenece a"
```

## Convenciones

| Convención | Valor |
|---|---|
| IDs | `UUID v7` (ordenable temporalmente, índice eficiente) |
| Timestamps | `TIMESTAMPTZ` en UTC, serializados como ISO 8601 |
| Soft delete | `deleted_at TIMESTAMPTZ NULL` donde aplique |
| Tenancy | Single-tenant por usuario; contenido (Items) global compartido |
| Hypertables 🕐 | `responses` y `fatigue_signals` particionadas por tiempo (TimescaleDB) |

## Índices clave

```sql
-- Ítems activos calibrados para selección CAT
CREATE INDEX idx_items_active_calibrated
  ON items (specialty_id, irt_b)
  WHERE status = 'validated'
    AND calibration_status = 'calibrated'
    AND deleted_at IS NULL;

-- Tarjetas vencidas para plan diario FSRS
CREATE INDEX idx_cards_due
  ON cards (user_id, due)
  WHERE state <> 'New';

-- Idempotencia (anti-duplicados offline sync)
-- responses: UNIQUE (user_id, idempotency_key)
-- review_logs: UNIQUE (user_id, idempotency_key)
```

## Orden de migraciones (Alembic)

```
specialties → users → medical_contributors → items
  → cards / responses / review_logs
    → knowledge_states → simulacros → fatigue_signals
      → item_calibration_history
        → hypertables (TimescaleDB)
```

## Tablas por pilar

| Pilar | Tablas | Notas |
|---|---|---|
| **FSRS-5** | `cards`, `review_logs` | Estado vigente + log inmutable para re-optimización |
| **CAT/IRT 4PL** | `simulacros`, `responses` (context=simulacro) | θ incremental, historial de ítems administrados |
| **DKT-lite** | `knowledge_states` | BKT v1 → migración a DKT neuronal (model_version) |
| **Banco + Auto-calibración** | `items`, `item_calibration_history`, `medical_contributors` | Workflow draft→validated, MMLE nocturno, drift detection |
| **Fatiga** | `fatigue_signals` | Heurística amber/red sobre telemetría pasiva |
| **Transversal** | `users`, `specialties`, `responses` | responses alimenta calibración + DKT + fatiga |
