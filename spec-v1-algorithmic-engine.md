# Spec v1 — Motor Algorítmico (4 Pilares)

> Fase SDD-Spec v1. Cobertura: FSRS-5, CAT/IRT 4PL, DKT-lite, Banco+Auto-calibración+Fatiga.
> RF-01 a RF-25. 12 tablas PostgreSQL + TimescaleDB. 6 grupos de API contracts.
> Para la capa de producto (RF-26 a RF-106), ver `spec-v2-product-layer.md`.
> **Estado de implementación (archive, 2026-07-04)**: ver `spec-status-matrix.md` — RF-01 a RF-25.

**Versión:** 1.0 · **Fase:** SDD-Spec · **Estado:** Draft para implementación
**Cambio:** "MIR EdTech de Frontera — la app definitiva para que los médicos estudien"
**Alcance:** MVP v1 (4 pilares deterministas). Fase 2 (RAG, multi-agente, ML burnout) fuera de alcance.

---

## 0. Convenciones transversales

| Convención | Valor |
|---|---|
| IDs | `UUID v7` (ordenable temporalmente, índice eficiente) |
| Timestamps | `TIMESTAMPTZ` en UTC, serializados como `ISO 8601` |
| Versionado API | Prefijo `/api/v1` |
| Auth | JWT (access 15 min) + refresh token rotativo (30 días, httpOnly) |
| Content-Type | `application/json` salvo indicación |
| Idempotencia | Header `Idempotency-Key: <UUID>` en POST de escritura |
| Errores | RFC 7807 (`application/problem+json`) |
| Paginación | Cursor-based: `?cursor=<opaque>&limit=<n≤100>` |
| θ (theta) | Habilidad latente IRT, escala logit, rango `[-4.0, +4.0]` |

---

## 1. Requisitos Funcionales por Pilar

### Pilar 1 — FSRS-5 (Spaced Repetition)

| ID | Requisito | Prioridad |
|---|---|---|
| RF-01 | Plan diario de repaso usando FSRS-5, priorizando tarjetas vencidas por riesgo de olvido. | Must |
| RF-02 | Al registrar un repaso, actualizar stability, difficulty, state y calcular next_due. | Must |
| RF-03 | Tope diario configurable ajustado por semáforo de fatiga. | Should |
| RF-04 | Parámetros FSRS por-usuario, re-optimizados con ≥1000 ReviewLogs. | Should |
| RF-05 | Entrelazar repaso FSRS con ítems diagnósticos débiles (DKT) en plan "Hoy". | Could |

### Pilar 2 — CAT / IRT 4PL

| ID | Requisito | Prioridad |
|---|---|---|
| RF-06 | Simulacro CAT con modelo 4PL, estimando θ incremental. | Must |
| RF-07 | Selección siguiente ítem: Maximum Fisher Information, solo ítems calibrados. | Must |
| RF-08 | Parada: SE(θ) ≤ 0.30 OR max_items=40 OR min_items=10 con SE estable. | Must |
| RF-09 | Resultado muestra θ como confianza (IC 95%), no nota cruda. | Must |
| RF-10 | Control de exposición (randomesque-5). | Should |
| RF-11 | Content balancing por cuotas de especialidad. | Should |
| RF-12 | Fallback a ítems provisional si banco calibrado insuficiente. | Should |

### Pilar 3 — DKT-lite

| ID | Requisito | Prioridad |
|---|---|---|
| RF-13 | KnowledgeState por (usuario, concepto) con p_mastery ∈ [0,1]. | Must |
| RF-14 | v1 usa BKT: actualiza p_mastery tras cada Response. | Must |
| RF-15 | Mapa de conocimiento expone p_mastery, tendencia, nº ítems, confianza. | Must |
| RF-16 | <5 observaciones → status="insufficient_data" (no debilidad). | Must |
| RF-17 | Migración a DKT neuronal (pyKT) con ≥50k secuencias. | Should |
| RF-18 | BKT alimenta plan diario priorizando zona de desarrollo próximo. | Could |

### Pilar 4 — Banco + Auto-calibración + Fatiga

| ID | Requisito | Prioridad |
|---|---|---|
| RF-19 | CRUD de Items con permisos: médicos crean/editan, opositores consumen. | Must |
| RF-20 | Todo Item con source trazable (official_exam/ugc). Sin fuente → rechazado. | Must |
| RF-21 | Workflow: draft → pending_review → validated. Solo validated entra a producción. | Must |
| RF-22 | Auto-calibración online: re-estima IRT (a,b,c,d) con datos reales, batch nocturno. | Must |
| RF-23 | Detección de fatiga heurística pasiva: semáforo green/amber/red. | Must |
| RF-24 | Marca ítems con drift para re-revisión médica. | Should |
| RF-25 | Analítica agregada por ítem: p-valor, tiempo medio, discriminación. | Should |

---

## 2. Esquemas de Datos (PostgreSQL)

> Ver `database-schema.md` para el diagrama ER completo (Mermaid).
> 12 tablas: users, medical_contributors, specialties, items, item_calibration_history, responses (hypertable), review_logs, cards, knowledge_states, simulacros, fatigue_signals (hypertable).

---

## 3. API Contracts (FastAPI · `/api/v1`)

### Auth
- POST /auth/register, POST /auth/login, POST /auth/refresh

### Study (FSRS)
- GET /today — plan diario (FSRS due + nuevas + débiles DKT), modulado por fatiga
- POST /review — registra repaso FSRS (idempotente)

### Items
- GET /items/{id}, GET /items?filters
- POST /items/submit — médico añade pregunta (rol: contributor)
- POST /items/{id}/validate — validación médica + seed IRT

### CAT
- POST /simulacro/start — inicia simulacro adaptativo
- POST /simulacro/{id}/answer — respuesta + selección siguiente ítem
- GET /simulacro/{id}/result — θ con IC95%, no nota cruda

### DKT
- GET /knowledge-map — grafo de especialidades con p_mastery

### Fatigue
- GET /fatigue/status — semáforo green/amber/red
- POST /fatigue/signal — telemetría pasiva

---

## 4. Algoritmos — Especificación

### FSRS-5 (py-fsrs)
- Scheduler con parameters=user.fsrs_params, desired_retention=user.desired_retention
- Estado en cards, log inmutable en review_logs
- next_due = intervalo que produce R(t)=desired_retention
- Re-optimización batch con ≥1000 logs (Optimizer recalcula w[0..18])

### CAT/IRT 4PL (catsim)
- P(θ) = c + (d−c) / (1 + exp(−a·(θ−b)))
- Estimador: EAP con prior N(0,1)
- Selección: Maximum Fisher Information + randomesque-5
- Parada: SE(θ) ≤ 0.30 OR item_count ≥ 40
- Cold-start: ítems provisional marcados non_scorable

### DKT-lite (BKT → neuronal)
- v1: BKT por concepto (p_init, p_transit, p_slip, p_guess)
- Actualización bayesiana tras cada Response
- <5 obs → insufficient_data
- Migración: pyKT (DKT/AKT) con ≥50k secuencias, shadow-mode primero

### Auto-calibración IRT (núcleo IA-first)
- Job nocturno MMLE/EM sobre matriz respuesta usuario×ítem
- Promoción: uncalibrated → provisional → calibrated
- Drift: |Δb| > 1.0 → needs_review médico
- Versionado en item_calibration_history

### Fatiga heurística
- Error maduras >30% → amber, >45% → red
- Cadencia <3s sostenido → amber, <2s → red
- Sesión nocturna 02:00-05:00 → amber
- Minutos consecutivos >50 → amber, >90 → red
- amber reduce recommended_load 30%, red 60%

---

## 5. Requisitos No Funcionales

- **Offline-first PWA**: repaso offline + sync idempotente (IndexedDB + Idempotency-Key)
- **Performance p95**: /today ≤200ms, /review ≤150ms, /simulacro/answer ≤300ms
- **Seguridad**: Argon2id, JWT RS256, GDPR (datos salud = categoría especial)
- **Accesibilidad**: WCAG 2.1 AA
- **Escalabilidad**: ~10k usuarios, servicios desacoplados, Redis cache, TimescaleDB hypertables

---

## 6. Métricas de Validación

- FSRS: error predicción retención ≤ 4%
- CAT: converge ≤ 40 ítems, SE ≤ 0.30 en ≥ 90% sesiones, correlación θ_CAT vs θ_full ≥ 0.95
- Calibración: ≥ 80% ítems con ≥200 respuestas alcanzan calibrated con SE(b) < 0.30
- DKT: AUC predicción siguiente respuesta ≥ 0.70

---

## 7. Dependencias

| Componente | Librería |
|---|---|
| SR engine | py-fsrs (FSRS-5) |
| CAT | catsim |
| DKT | pyKT + BKT propio (v1) |
| Calibración | scipy/numpy (MMLE/EM) |
| Backend | FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic |
| Datos | PostgreSQL 16 + TimescaleDB + Redis 7 (+ pgvector F2) |
| Frontend | Next.js 15 + React 19 + Tailwind 4 + Zustand 5 + Zod 4 |
| Auth | python-jose (RS256) + argon2-cffi |
