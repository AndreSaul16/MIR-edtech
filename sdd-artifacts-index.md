# SDD Artifacts Index — MIR EdTech de Frontera

> **Manifiesto de artefactos SDD generados hasta la fecha.**
> Cualquier herramienta AI (antigraviti, otro agente, etc.) puede leer este archivo
> para entender el estado del proyecto y dónde encontrar cada artefacto.

## Estado del ciclo SDD

```
explore ✅ → propose ✅ → spec ✅ (v1+v2+v3) → design ✅ → tasks ✅ → apply ⏳ → verify 🔲 → archive 🔲
```

## Artefactos en disco

| Fase | Archivo | Descripción | RFs |
|------|---------|-------------|-----|
| **Input** | `deep-research-report.md` | Investigación original — pain points MIR, soluciones IA-first | — |
| **Input** | `MIR research.md` | Investigación técnica — 6 pilares, 75 fuentes, librerías específicas | — |
| **Explore** | *(en engram memory)* | Análisis de ambos documentos, síntesis de oportunidades | — |
| **Propose** | `sdd-proposal.md` | RFC completo — visión, scope, stack, decisiones, riesgos, métricas | — |
| **Spec v1** | `spec-v1-algorithmic-engine.md` | Motor algorítmico: FSRS-5, CAT/IRT, DKT-lite, banco+autocalibración+fatiga | RF-01 a RF-25 |
| **Spec v2** | `spec-v2-product-layer.md` | Capa de producto: social, gamificación, media, notificaciones, onboarding, búsqueda, pagos, analytics, paths, recomendaciones, auth, authoring | RF-26 a RF-106 |
| **Spec v3** | `spec-v3-ai-generative.md` | Capa IA generativa: anatomía 3D (Three.js), tutor IA conversacional (RAG+LangGraph+NLI), generación casos clínicos (CoD+CoVe), documentos personalizados, gen imágenes médicas (F2) | RF-107 a RF-152 |
| **Schema** | `database-schema.md` | Diagrama ER Mermaid — 12 tablas PostgreSQL + TimescaleDB (motor algorítmico) | — |
| **Design** | `sdd-design.md` | Design doc completo: 20 servicios, frontend PWA+3D, MongoDB, LangGraph, infra cloud, seguridad, 8 diagramas Mermaid, 10 ADRs | RF-01 a RF-152 |
| **Tasks** | `sdd-tasks.md` | Backlog ágil de implementación desglosado en 4 Milestones y 17 tickets | RF-01 a RF-152 |
| **Apply (M1)** | `infra/db/migrations/` | Migraciones SQL iniciales (Up/Down) y configuración de Hypertables de TimescaleDB | — |
| **Apply (M1)** | `services/auth-svc/` | Microservicio de Autenticación y Autorización en FastAPI con Argon2id, JWT RS256 y JWKS | — |
| **Apply (M1)** | `services/gateway/` | API Gateway asíncrono en FastAPI con soporte para Streaming (SSE) y proxy transparente | — |
| **Apply (M1)** | `apps/web/` | BFF de Next.js 15 (App Router) con gestión segura de cookies HttpOnly y middleware de rutas | — |

## Pendiente de crear

| Fase | Artefacto | Descripción |
|------|-----------|-------------|
| **Apply** | *(código)* | Implementación |
| **Verify** | `sdd-verify.md` | Validación contra specs |
| **Archive** | `sdd-archive.md` | Sync specs finales + changelog |

## Decisiones clave resueltas

1. **Banco de preguntas**: Mixto — UGC médico (médicos añaden preguntas) + fuentes abiertas (exámenes oficiales). Sistema IA-first con automejora.
2. **Expertise médico**: Disponible — médicos validan contenido y calibran ítems IRT.
3. **Gamificación**: Auto-comparación como motor principal (tu yo del pasado). Social positiva (grupos colaborativos, kudos, no competitivo tóxico).
4. **Sesiones multiusuario**: MongoDB (NoSQL) para tiempo real. PostgreSQL para datos relacionales.
5. **Stack**: Next.js 15 + React 19 + Tailwind 4 (PWA) / Python FastAPI / PostgreSQL + TimescaleDB + MongoDB + Redis.

## Stack tecnológico

```
Frontend:  Next.js 15 (App Router) + React 19 (Compiler) + Tailwind 4 + Zustand 5 + Zod 4
Backend:   Python FastAPI (servicios desacoplados por pilar)
Datos:     PostgreSQL 16 + TimescaleDB + MongoDB (sesiones RT) + Redis 7
           pgvector (RAG embeddings — BioBERT 768 dims)
ML:        py-fsrs (FSRS-5) + catsim (IRT 4PL) + pyKT (DKT) + scikit-learn (fatiga)
           RAGFlow + BioBERT + BM25 + RRF (RAG médico)
           NLI: DeBERTa-v3-large-mnli (verificación anti-alucinación)
           LLM: GPT-4 / Claude / MedLM (capa abstracta multi-proveedor)
3D:        Three.js + @react-three/fiber + @react-three/drei (anatomía interactiva)
Auth:      JWT RS256 + Argon2id + OAuth (Google/Apple) + MFA TOTP
Infra:     PWA offline-first (Service Workers + IndexedDB) + CDN (media + modelos 3D)
```

## Cómo continuar

Si eres una herramienta AI retomando este proyecto:

1. **Lee este archivo primero** — `sdd-artifacts-index.md`
2. **Lee la propuesta** — `sdd-proposal.md` (visión y decisiones)
3. **Lee las specs** — `spec-v1-algorithmic-engine.md` + `spec-v2-product-layer.md` + `spec-v3-ai-generative.md` (RF-01 a RF-152)
4. **Lee el schema** — `database-schema.md` (modelo de datos relacional)
5. **Consulta engram memory** — proyecto `mir`, topic_keys `sdd/mir-edtech/*`
6. **Siguiente fase**: Design (arquitectura de servicios + NoSQL schema + frontend PWA + 3D + RAG + LangGraph)
