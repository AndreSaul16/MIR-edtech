-- ============================================================================
-- ROLLBACK - ELIMINACIÓN DE TABLAS E HYPERTABLES EN ORDEN INVERSO
-- ============================================================================

-- 1. Eliminar Índices Avanzados
DROP INDEX IF EXISTS idx_fatigue_user_computed;
DROP INDEX IF EXISTS idx_responses_user_item;
DROP INDEX IF EXISTS uk_responses_idempotency;
DROP INDEX IF EXISTS idx_cards_due;
DROP INDEX IF EXISTS idx_items_active_calibrated;

-- 2. Eliminar Hypertables de TimescaleDB (Nota: TimescaleDB maneja esto con DROP TABLE)
DROP TABLE IF EXISTS fatigue_signals;
DROP TABLE IF EXISTS responses;

-- 3. Eliminar Tablas de Conocimiento y Simulacros
DROP TABLE IF EXISTS knowledge_states;
DROP TABLE IF EXISTS simulacros;

-- 4. Eliminar Tablas de FSRS-5 (Repaso Espaciado)
DROP TABLE IF EXISTS review_logs;
DROP TABLE IF EXISTS cards;

-- 5. Eliminar Tablas de Banco de Preguntas e IRT
DROP TABLE IF EXISTS item_calibration_history;
DROP TABLE IF EXISTS items;

-- 6. Eliminar Tablas de Usuarios y Colaboradores
DROP TABLE IF EXISTS medical_contributors;
DROP TABLE IF EXISTS users;

-- 7. Eliminar Tabla de Especialidades / Taxonomía
DROP TABLE IF EXISTS specialties;

-- 8. Eliminar Extensiones (Opcional, pero limpio para desarrollo local)
-- DROP EXTENSION IF EXISTS "uuid-ossp";
-- DROP EXTENSION IF EXISTS "citext";
-- DROP EXTENSION IF EXISTS "timescaledb" CASCADE;
