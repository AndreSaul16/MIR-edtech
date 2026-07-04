# SDD Verification Report — MIR EdTech de Frontera

**Change**: `mir-edtech-frontier-platform`
**Version**: Spec v1+v2+v3 (152 RFs)
**Mode**: Standard (no Strict TDD — no test runner configured, no test files found)
**Date**: 2026-06-29

---

## Completeness

| Metric | Value |
|--------|-------|
| Tasks total | 17 |
| Tasks complete (implemented) | 15 |
| Tasks incomplete (not implemented) | 1 (TICKET-013 billing-svc) |
| Tasks partially implemented | 3 (TICKET-006, TICKET-007, TICKET-010) |

### Incomplete / Partial Tasks

| Ticket | Status | Issue |
|--------|--------|-------|
| TICKET-006 | ⚠️ PARTIAL | Spec requires FSRS-5 (`py-fsrs`); implemented SM-2 instead |
| TICKET-007 | ⚠️ PARTIAL | Spec requires IRT 4PL; implemented 3PL instead. No `catsim` integration. |
| TICKET-013 | ❌ MISSING | `billing-svc` not implemented. No Stripe integration exists. |
| TICKET-010 | ⚠️ PARTIAL | `study-svc` not implemented as separate service. Functionality partially covered by `algorithm-svc` + `progress-svc` |
| TICKET-011 | ⚠️ PARTIAL | PWA exam UI only has middleware + basic app scaffold. No exam components (ReviewCard, DailyPlan), no offline-first IndexedDB, no keyboard shortcuts, no WCAG compliance |
| TICKET-014 | ⚠️ PARTIAL | RAG pipeline, pgvector, LangGraph not implemented. `nli-svc` covers only the NLI verification aspect, not the full tutor pipeline |
| TICKET-015 | ⚠️ PARTIAL | `virtual-patient-svc` exists but has no LangGraph agents, no WebSocket audio streaming, no Whisper STT, no ElevenLabs TTS |
| TICKET-017 | ⚠️ PARTIAL | `webxr-svc` has scene manifests but no actual Three.js/React Three Fiber code, no `@react-three/xr`, no Draco compression pipeline |

---

## Build & Tests Execution

**Build**: ⚠️ NOT RUN (Docker build would likely succeed for most services)
**Reason**: No test files exist to run. `glob("services/*/app/tests/*.py")` returned zero results.

**Tests**: ❌ 0 tests exist across all 14 services
**CI Pipeline**: Tests job runs `python -m pytest app/tests/` per service — will fail because the directory doesn't exist in any service.

**Coverage**: ➖ Not available (no test files to measure)

---

## Spec Compliance Matrix

### Key Architectural Decisions from Design

| ADR | Decision | Status | Evidence |
|-----|----------|--------|----------|
| ADR-011 | Draco compression for 3D assets | ❌ MISSING | `webxr-svc/app/scenes.py` — no Draco references. Scene data is mock only. |
| ADR-012 | Transactional Outbox Pattern (Mongo→Postgres) | ❌ MISSING | Not implemented in `session-svc` or any service. |
| ADR-006 | NLI barrier (DeBERTa-v3) | ⚠️ PARTIAL | `nli-svc` exists but uses regex rule-based parser, no DeBERTa model integration. |
| ADR-004 | MongoDB for sessions RT | ✅ YES | `session-svc` uses MongoDB with replica set rs0. |
| ADR-008 | BKT before DKT | ✅ YES | `algorithm-svc/app/knowledge_tracing.py` implements BKT correctly. |
| ADR-009 | Auto-calibration MMLE nocturnal | ⚠️ PARTIAL | Schema has `item_calibration_history` table. No calibration worker code exists. |
| ADR-010 | Auto-comparison gamification | ⚠️ DEVIATED | `gamification-svc` avoids leaderboards ✅ but `progress-svc/routes.py` has `/leaderboard/{topic}` endpoint ranking peers by `total_correct` ❌ |

### Service Implementation vs Design

| Design Service | Implemented As | Status |
|----------------|---------------|--------|
| auth-svc | ✅ auth-svc | Full — JWT RS256 + JWKS + Argon2id ✅ |
| study-svc | ⚠️ algorithm-svc (partial) | Algorithm core only. No daily plan, no FSRS review flow |
| cat-svc | ⚠️ algorithm-svc (partial) | 3PL IRT (not 4PL). No `catsim`, no CAT simulation, no EAP/MLE |
| dkt-svc | ⚠️ algorithm-svc (partial) | BKT only (correct per cold-start ADR). No DKT migration path coded |
| calibration-svc | ❌ NOT IMPLEMENTED | Schema exists, no worker |
| fatigue-svc | ✅ wearables-svc | HRV-based fatigue ✅. Includes biometric ingest endpoint. |
| social-svc | ❌ NOT IMPLEMENTED | No groups, no forums, no mentorship |
| session-svc | ✅ session-svc | MongoDB + WebSocket + Redis Pub/Sub ✅ |
| notification-svc | ✅ notification-svc | In-memory only, no push/email dispatch |
| billing-svc | ❌ NOT IMPLEMENTED | No Stripe integration |
| search-svc | ❌ NOT IMPLEMENTED | No full-text search |
| media-svc | ❌ NOT IMPLEMENTED | No upload/CDN |
| content-svc | ✅ content-svc | Routes file exists |
| tutor-svc | ⚠️ nli-svc (partial) | NLI verification only. No RAG, no LangGraph, no LLM |
| ai-gen-svc | ❌ NOT IMPLEMENTED | No case generation, no CoD/CoVe |
| anatomy-svc | ⚠️ webxr-svc (partial) | Scene manifests only. No 3D models, no glTF pipeline |
| analytics-svc | ✅ analytics-svc | In-memory analytics ✅ |
| gamification-svc | ✅ gamification-svc | XP/levels/badges/streaks ✅. Auto-comparison ✅ |
| recommendation-svc | ❌ NOT IMPLEMENTED | — |
| path-svc | ❌ NOT IMPLEMENTED | — |

**Summary**: 11 of 20 design services implemented (55%), 3 partially, 6 missing entirely.

---

## Correctness (Static — Structural Evidence)

### Critical Spec Requirements

| Requirement | Status | Notes |
|------------|--------|-------|
| JWT RS256 with JWKS | ✅ IMPLEMENTED | `auth-svc/app/auth.py` uses RS256. JWKS endpoint at `/.well-known/jwks.json` |
| Argon2id password hashing | ✅ IMPLEMENTED | OWASP-recommended params (time_cost=3, memory_cost=65536, parallelism=4) |
| FSRS-5 algorithm (`py-fsrs`) | ❌ WRONG ALGORITHM | SM-2 implemented instead. `spaced_repetition.py` uses SuperMemo 2 formula, not FSRS-5 stability/difficulty model |
| IRT 4PL model | ❌ WRONG MODEL | 3PL implemented. Missing `d` (inattention) parameter. No `catsim` library used. |
| MongoDB replica set (rs0) | ✅ IMPLEMENTED | docker-compose.yml: `mongod --replSet rs0` + init script |
| Redis Pub/Sub for WebSocket | ✅ IMPLEMENTED | `redis_pubsub.py` with publish/subscribe/unsubscribe |
| BKT knowledge tracing | ✅ IMPLEMENTED | Correct Bayesian update formulas in `knowledge_tracing.py` |
| HRV-based fatigue detection | ✅ IMPLEMENTED | `fatigue_engine.py` uses HRV, HR elevation, stress index |
| TimescaleDB hypertables | ✅ IMPLEMENTED | `responses` and `fatigue_signals` hypertables with composite PKs |
| Composite primary keys for hypertables | ✅ IMPLEMENTED | `PRIMARY KEY (id, server_ts)` on responses |
| Positive self-comparison (no toxic ranking) | ⚠️ CONTRADICTED | `progress-svc` has `/leaderboard/{topic}` ranking users by total correct answers |
| Draco compression for 3D | ❌ MISSING | No Draco references anywhere |
| Transactional Outbox Pattern | ❌ MISSING | No outbox pattern in session-svc |
| Next.js 15 + React 19 + Tailwind 4 | ✅ IMPLEMENTED | `apps/web/package.json` confirms |
| Zustand 5 + Zod 4 | ✅ IMPLEMENTED | Package.json dependencies |

---

## Coherence (Design)

| Decision | Followed? | Notes |
|----------|-----------|-------|
| PWA web-first (ADR-001) | ✅ Yes | Next.js PWA scaffold |
| Python FastAPI (ADR-002) | ✅ Yes | All 14 services are FastAPI |
| pgvector for RAG (ADR-003) | ➖ N/A | RAG not implemented yet |
| MongoDB for RT sessions (ADR-004) | ✅ Yes | session-svc uses MongoDB |
| LangGraph for tutor (ADR-005) | ❌ Not implemented | No LangGraph code exists |
| NLI anti-hallucination (ADR-006) | ⚠️ Partial | Rule-based parser, not DeBERTa |
| Three.js via R3F (ADR-007) | ❌ Not implemented | No Three.js/frontend 3D code |
| BKT cold start (ADR-008) | ✅ Yes | BKT implemented |
| MMLE nocturnal calibration (ADR-009) | ❌ Not implemented | Schema exists, no worker |
| Self-comparison gamification (ADR-010) | ⚠️ Deviated | progress-svc has peer leaderboard |
| Draco compression (ADR-011) | ❌ Not implemented | No Draco at all |
| Outbox pattern (ADR-012) | ❌ Not implemented | No outbox pattern |
| Voice STT/TTS (ADR-013) | ❌ Not implemented | nli-svc handles text only, no Whisper/ElevenLabs |
| WebXR spatial (ADR-014) | ❌ Not implemented | Scene manifests only, no @react-three/xr |

---

## File Structure Completeness

### Per-Service Checklist

| Service | app/main.py | app/config.py | app/routes.py | Dockerfile | requirements.txt |
|---------|:-----------:|:------------:|:------------:|:----------:|:----------------:|
| auth-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| gateway | ⚠️ (flat main.py) | ❌ (no app/) | ❌ (no app/) | ✅ | ✅ |
| session-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| nli-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| algorithm-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| question-bank-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| content-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| progress-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| wearables-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| gamification-svc | ✅ | ✅ | ✅ | ✅ | ✅ |
| notification-svc | ✅ | ❌ (no config.py) | ✅ | ✅ | ✅ |
| analytics-svc | ✅ | ❌ (no config.py) | ✅ | ✅ | ✅ |
| virtual-patient-svc | ✅ | ❌ (no config.py) | ✅ | ✅ | ✅ |
| webxr-svc | ✅ | ✅ | ✅ | ✅ | ✅ |

### Infrastructure Directory Completeness

| Artifact | Status | Notes |
|----------|--------|-------|
| `docker-compose.yml` | ✅ | All 14 services + 4 infrastructure services |
| `Makefile` | ✅ | Basic targets: up/down/build/test/lint/clean |
| `.github/workflows/ci.yml` | ✅ | Lint → Test → Security Scan → Build & Push → Deploy |
| `deploy/k8s/` | ⚠️ Partial | Only 4 manifests (auth-svc, gateway, ingress, secrets). Missing 12 service deployments. |
| `deploy/helm/mir/` | ✅ | Chart.yaml, values.yaml, templates/ |
| `deploy/terraform/main.tf` | ✅ | PostgreSQL, Redis, MongoDB via Helm |
| `deploy/vault/init-vault.sh` | ✅ | PKI for JWT RS256, KV secrets for DB/LLM/SMTP |
| `infra/db/migrations/` | ✅ | Up + Down migration with TimescaleDB hypertables |

---

## Tickets Status Table

| Ticket | Name | Status | Critical Issues |
|--------|------|--------|-----------------|
| TICKET-001 | Monorepo + Docker Compose + CI | ✅ PASS | — |
| TICKET-002 | PostgreSQL/TimescaleDB Migrations | ✅ PASS | Hypertables correctly configured with composite PKs |
| TICKET-003 | Auth Service (JWT RS256 + JWKS) | ✅ PASS | RS256 + JWKS + Argon2id all verified |
| TICKET-004 | Next.js BFF + API Gateway | ✅ PASS | Next.js 15, React 19, Tailwind 4, middleware auth |
| TICKET-005 | Session Service (WebSocket + MongoDB) | ✅ PASS | Mongo + Redis Pub/Sub correctly implemented |
| TICKET-006 | FSRS-5 Spaced Repetition | ❌ FAIL | SM-2 implemented instead of FSRS-5 (wrong algorithm) |
| TICKET-007 | CAT/IRT 4PL Adaptive Testing | ❌ FAIL | 3PL instead of 4PL, no `catsim`, no EAP/MAP/MLE |
| TICKET-008 | DKT/BKT Knowledge Tracing | ⚠️ PASS (BKT only) | BKT correct per cold-start ADR. DKT not started. |
| TICKET-009 | Fatigue Detection | ✅ PASS | HRV-based via wearables-svc |
| TICKET-010 | Study Service (exam orchestration) | ⚠️ PARTIAL | Algorithm-svc covers core. No study flow orchestration. |
| TICKET-011 | PWA Exam UI | ⚠️ PARTIAL | Only middleware + scaffold. No exam components. |
| TICKET-012 | Gamification Service | ✅ PASS (⚠️) | Good XP/badges/streaks. But progress-svc has peer leaderboard that contradicts ADR-010. |
| TICKET-013 | Billing Service (Stripe) | ❌ FAIL | Not implemented at all |
| TICKET-014 | Tutor RAG + NLI | ⚠️ PARTIAL | NLI parser only. No RAG, pgvector, LangGraph, LLM integration |
| TICKET-015 | Virtual Patients (LangGraph VSP) | ⚠️ PARTIAL | Scaffold only. No LangGraph agents, no audio pipeline |
| TICKET-016 | Hybrid Commute Mode | ✅ PASS | nli-svc handles voice+text input with fatigue detection |
| TICKET-017 | Spatial Computing (WebXR) | ⚠️ PARTIAL | Scene manifests only. No Three.js, no Draco compression, no @react-three/xr |

---

## Issues Found

### CRITICAL (must fix before archive)

1. **FSRS-5 not implemented** (TICKET-006): The design explicitly requires `py-fsrs` (FSRS-5) — the industry-leading spaced repetition algorithm with 19-trainable-parameter model. The implementation uses SM-2 (1987 algorithm). This is a core design deviation that affects the product's key differentiator.

2. **IRT 4PL not implemented** (TICKET-007): Spec requires IRT 4-parameter logistic model (discrimination, difficulty, pseudo-guessing, inattention). Implementation is 3PL (missing inattention parameter `d`). No `catsim` library integration. No EAP/MLE/MAP ability estimation.

3. **Billing service missing entirely** (TICKET-013): No Stripe integration. The freemium business model cannot function without this.

4. **Zero test files across all services**: CI pipeline will fail. No test coverage exists. The `pytest app/tests/` command in CI tests all service directories that have no `tests/` subdirectory.

5. **progress-svc leaderboard contradicts ADR-010**: The `/leaderboard/{topic}` endpoint ranks users by `total_correct` — this is explicitly prohibited by ADR-010 (gamification auto-comparación, no toxic peer ranking).

### WARNING (should fix)

6. **6 design services not implemented**: social-svc, search-svc, media-svc, calibration-svc, ai-gen-svc, recommendation-svc, path-svc, billing-svc. These represent ~40% of the design's service architecture.

7. **No test files exist**: 0 tests across 14 services. CI pipeline references `app/tests/` which doesn't exist.

8. **K8s manifests incomplete**: Only auth-svc, gateway, ingress, and secrets deployed. Missing 12 service deployments.

9. **gateway service structure inconsistent**: Flat structure (main.py in root) instead of `app/main.py` pattern used by every other service.

10. **3 services missing `app/config.py`**: notification-svc, analytics-svc, virtual-patient-svc have no config module — may use hardcoded values.

11. **Transactional Outbox Pattern not implemented** (ADR-012): MongoDB↔PostgreSQL consistency is unaddressed.

12. **Draco compression not implemented** (ADR-011): 3D assets pipeline missing.

13. **nli-svc uses rule-based parser, not DeBERTa** (ADR-006): The "NLI barrier" is regex, not a neural model.

### SUGGESTION (nice to have)

14. **virtual-patient-svc** and **webxr-svc** are mock/scaffold only. Real implementations need LangGraph agents + WebRTC for VSP; Three.js/R3F + Draco for WebXR.

15. **in-memory state stores**: Most services use Python dicts (`profiles: dict[str, ...]`) instead of persistent database connections. Acceptable for scaffolding but needs migration to PostgreSQL before production.

16. **No OpenAPI/Swagger documentation beyond FastAPI auto-generated `/docs`**.

17. **No Prometheus metrics or OpenTelemetry tracing** in any service (design §6.4 requires both).

18. **No PWA offline-first features**: Service Worker registration, IndexedDB sync queue, offline-capable study UI (design §4.4) are not implemented.

---

## Verdict

**FAIL — 3 CRITICAL issues must be resolved before archive**

The implementation correctly establishes the infrastructure foundation (Docker Compose, CI/CD, migrations, auth, sessions) and demonstrates the correct architecture pattern. However, the two most important algorithmic differentiators (FSRS-5 and IRT 4PL) are implemented with wrong/simplified algorithms, billing is entirely absent, and there are zero tests. Additionally, the progress-svc leaderboard contradicts the explicit "no toxic peer ranking" design decision. These issues must be addressed before proceeding to archive.

**Overall readiness for archive**: 45% — Infrastructure layer is solid; algorithmic core needs revision; product layer is mostly missing; frontend is scaffold-only.
