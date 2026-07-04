# Matriz de estado — RF-01 a RF-152

> Anexo de archivo del ciclo SDD. Cierra el estado de implementación de las specs
> `spec-v1-algorithmic-engine.md`, `spec-v2-product-layer.md` y
> `spec-v3-ai-generative.md` **sin reescribirlas**. Ver `sdd-archive.md` para el
> cierre narrativo y `docs/pending.md` para el backlog priorizado.
>
> **Granularidad**: por clúster de dominio (los mismos usados en cada spec y en la
> tabla "Cobertura de RFs por servicio" de `sdd-design.md`), con excepciones
> puntuales por RF cuando hay evidencia específica de código leída en esta pasada
> de archivo. `sdd-verify-2.md`/`sdd-verify-3.md` auditaron a nivel de
> ticket/servicio, no RF-por-RF — esta matriz hereda esa granularidad en vez de
> inventar una precisión que no fue verificada.
>
> Leyenda: ✅ implementado · ⚠️ parcial / con fallback determinista · 🔲 no implementado

## Spec v1 — Motor algorítmico (RF-01 a RF-25)

| RFs | Dominio | Estado | Evidencia |
|---|---|:---:|---|
| RF-01–RF-05 | FSRS-5 | ⚠️ | Motor real (`py-fsrs` `Scheduler`, 19 pesos canónicos) validado en vivo (`stability=15.6911`). RF-01/02 ✅. **RF-03** (tope diario ajustado por fatiga) no conectado: `wearables-svc` calcula el semáforo pero ningún servicio lo consume. **RF-04** (re-optimización por usuario ≥1000 logs) no existe (no hay worker). RF-05 (entrelazar con gaps DKT en "Hoy") no confirmado en `study-svc::today_plan`. |
| RF-06–RF-12 | CAT / IRT 4PL | ⚠️ | El modelo matemático 4PL es correcto (`irt.py`: `irt_probability`, `information`, `select_next_item` con randomesque-5 → **RF-10 ✅**). Pero **no existe un bucle de sesión CAT persistido**: `algorithm-svc/routes.py` expone `/submit`, `/recommend`, `/state` sobre diccionarios en memoria por respuesta individual, sin objeto de sesión con θ/SE acumulado. **RF-08** (parada por SE≤0.30) y **RF-11** (content balancing por cuotas) no tienen código. `study-svc` acepta `mode="simulacro"` pero no se confirmó un flujo CAT diferenciado de `mode="tutor"`. |
| RF-13–RF-18 | DKT-lite | ⚠️ | BKT real y correcto (`knowledge_tracing.py`) — decisión ADR-008 (cold start). **RF-17** (migración a DKT neuronal con `pyKT` tras ≥50k secuencias) es explícitamente Fase 2 en la propia spec; no implementado, como se esperaba. |
| RF-19–RF-25 | Banco + auto-calibración + fatiga | ⚠️ | `question-bank-svc` CRUD ✅. `calibration-svc` implementa MMLE/EM real (`scipy.optimize`) — **RF-22** (batch nocturno) parcial: el endpoint síncrono funciona pero `app/worker.py::run_nightly` es un stub no-op. `wearables-svc` cubre la heurística de fatiga (RF-23) pero aislada (no dispara efectos en otros servicios). |

## Spec v2 — Capa de producto (RF-26 a RF-106)

| RFs | Dominio | Estado | Evidencia |
|---|---|:---:|---|
| RF-26–RF-36 | Multiusuario / social | ⚠️ | `social-svc` completo (grupos, roles, metas, feed, mensajería, foro con votos) ✅ backend. Sin UI (`groups`/`forum` no están en `apps/web/src/app/(main)/`). Mentoría (RF-34) no evidenciada. |
| RF-37–RF-48 | Gamificación social positiva | ⚠️ | `gamification-svc` (XP, niveles, badges) + `progress-svc` (`personal-best`, ADR-010 sin leaderboard) ✅ backend, confirmado en vivo. Sin UI de timeline "Tu viaje MIR" (RF-45) dedicada. |
| RF-49–RF-56 | Media rico | ⚠️ | `media-svc` existe pero `LocalStorageBackend`/`NoopImageProcessor` están hardcodeados: sin CDN real, sin transcodificación WebP/AVIF (RF-50), sin URLs firmadas reales (RF-51). |
| RF-57–RF-62 | Notificaciones | ⚠️ | `notification-svc` persiste y expone preferencias ✅, pero el dispatch real (push FCM/APNs, email SMTP) está comentado — hoy no se envía nada fuera de la BD. |
| RF-63–RF-67 | Onboarding | 🔲 | No hay wizard de registro multi-paso, assessment inicial ni tutorial guiado en `apps/web`; no existe servicio ni ruta dedicada. |
| RF-68–RF-73 | Búsqueda y discovery | ⚠️ | `search-svc` real (BM25-lite, autocomplete, browse por especialidad) ✅ backend. Sin UI de búsqueda ni integración de "continúa donde lo dejaste" en home (RF-73). |
| RF-74–RF-78 | Pagos / billing | ⚠️ | `billing-svc` cubre checkout/webhook/cancel/usage con Stripe (SDK importado de forma perezosa) ✅. Códigos promocionales (RF-76) y becas (RF-77) no tienen endpoint. Sin UI de billing. |
| RF-79–RF-85 | Analytics personal | ⚠️ | `analytics-svc` (dashboard, cohortes) ✅ backend. Predicción de nota MIR (RF-80), export CSV/PDF (RF-84) y heatmap tipo GitHub (RF-85) no confirmados. |
| RF-86–RF-89 | Learning paths | ⚠️ | `path-svc` real (orden topológico Kahn, plan de estudio semanal) ✅ backend. Sin UI de paths. |
| RF-90–RF-92 | Recomendación engine | ✅ | `recommendation-svc` implementa fusión híbrida real (content-based + CF + gaps de `algorithm-svc` vía httpx, con fallback local si no responde). Backend sólido; integración en home no confirmada. |
| RF-93–RF-99 | Auth avanzada | 🔲 | `auth-svc` solo expone `register`/`login`/`jwks.json`. **Ninguna** de OAuth Google/Apple, magic link, reset password, verificación de email, MFA TOTP, gestión de sesiones/dispositivos o delete-account GDPR tiene código — hueco real, no solo de UI. |
| RF-100–RF-106 | Authoring de contenido | 🔲 | `content-svc` solo tiene `upload`/`serve` sobre filesystem local. Sin editor WYSIWYG/LaTeX, plantillas de pregunta, bulk import, workflow de revisión extendido ni versionado. |

## Spec v3 — IA generativa (RF-107 a RF-152)

| RFs | Dominio | Estado | Evidencia |
|---|---|:---:|---|
| RF-107–RF-118 | Anatomía 3D | ⚠️ | `anatomy-svc` (catálogo real, seed idempotente) + visor WebXR (`R3F` + Draco, dispose correcto, AR/VR detection) ✅ validados en vivo. Cross-section/clipping (RF-112), labels bilingües (RF-113), anotaciones custom médicas (RF-117) y screenshot compartible (RF-118) no confirmados. |
| RF-119–RF-131 | Tutor IA RAG | ✅ | `tutor-svc` es el servicio más completo del corte: BM25+pgvector real+RRF, NLI real (DeBERTa-v3-MNLI) y LLM multi-proveedor reales y activables por env (no solo detectados), streaming SSE, feedback endpoint — validado en vivo end-to-end. Modos "quiz me"/"explícame esto" (RF-126, RF-127), rate limiting (RF-130) y multi-idioma explícito (RF-131) no confirmados como features distintas. |
| RF-132–RF-140 | Generación casos clínicos IA | ⚠️ | `ai-gen-svc` implementa el pipeline CoD (3 pasadas) + CoVe (consistencia clínica) real, validado en vivo (`cod_passes=3`, `cove_verified=true`) — pero **los proveedores LLM reales no están implementados** (`NotImplementedError` explícito en `_RealProviderBase.densify`); siempre corre sobre plantillas deterministas por especialidad. Batch generation (RF-139) y feedback loop de drift con `calibration-svc` (RF-140) no confirmados. |
| RF-141–RF-147 | Documentos y resúmenes personalizados | 🔲 | No existe servicio ni ruta para este dominio (no hay generación de resúmenes/study-sheets/mapas conceptuales ni export PDF). |
| RF-148–RF-152 | Generación imágenes médicas IA (F2) | 🔲 | Explícitamente diferido a Fase 2 en la propia spec v3; no implementado, como estaba previsto. |

## Resumen cuantitativo

| Estado | Clústeres de dominio | RFs aproximados que cubren |
|---|:---:|---:|
| ✅ Implementado | 2 / 21 | RF-90–92, RF-119–131 (~16 RFs) |
| ⚠️ Parcial / fallback | 14 / 21 | la mayoría de v1 y v2 (~116 RFs) |
| 🔲 No implementado | 5 / 21 | onboarding, auth avanzada, authoring, documentos, imágenes IA F2 (~40 RFs) |

Los 152 RFs quedan así con overhead de trazabilidad: cada uno pertenece a exactamente
un clúster de esta tabla (rangos contiguos, sin huecos ni superposiciones — ver
`sdd-archive.md` §"Metodología" para el detalle de cómo se derivó cada estado).
