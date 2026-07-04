# RFC — MIR EdTech de Frontera
## Propuesta de Cambio (Propose Phase / SDD)

**Change ID:** `mir-edtech-frontier-platform`
**Estado:** Propuesta · Greenfield
**Autor:** SDD Propose Agent (Claude Opus)
**Fecha:** 2026-06-29
**Documentos base:** `deep-research-report.md`, `MIR research.md` (75 fuentes)

---

## 1. Intent (Intención)

### El problema
La preparación del MIR está roto por diseño, no por falta de esfuerzo. Los datos de la investigación lo dejan claro: el fracaso y el burnout de los opositores **no derivan de insuficiencia intelectual, sino de un diseño formativo iatrogénico** —jornadas de ~70h/semana, simulacros artificialmente punitivos que destruyen la autoeficacia, calendarios estáticos que provocan el *plateau* de las ~140 netas, y un modelo "talla única" sobre un temario inabarcable. El ecosistema actual es un oligopolio (CTO, AMIR, PROMIR, Mediplus) construido sobre **fuerza bruta cognitiva**.

### Por qué ahora
Por primera vez convergen seis tecnologías maduras y de código abierto que permiten desmantelar ese modelo: FSRS-5 (memoria), Deep Knowledge Tracing (diagnóstico), CAT/IRT (evaluación adaptativa), Medical RAG (tutor anclado), LangGraph (orquestación con verificación) y modelado computacional de fatiga. PROMIR ya demostró con su IA "MIRI" que un modelo generativo puede ser teóricamente #1 en el MIR 2025 —pero **ningún competidor combina las seis capas**. Esa convergencia es la ventana.

### Visión (1 frase)
> **No construimos una academia digital: construimos un sistema de soporte vital de la cognición que optimiza algorítmicamente el aprendizaje médico y prioriza matemáticamente la salud mental del opositor en su ruta a la excelencia clínica.**

---

## 2. Scope (Alcance)

### MVP (v1) — "El núcleo de precisión defendible"
Priorizamos los pilares que (a) tienen mayor impacto en el dolor real y (b) son técnicamente deterministas y verificables —dejando lo más sensible (alucinación médica) para fase 2 con guardarraíles maduros.

| # | Pilar | En MVP | Justificación |
|---|-------|--------|---------------|
| 1 | **FSRS-5** (py-fsrs) | ✅ Core | -20-30% volumen de repaso con misma retención. ROI inmediato, sin riesgo clínico. Es el motor de retención. |
| 2 | **CAT / IRT 4PL** (catsim) | ✅ Core | Ataca directamente el dolor #1 (simulacros punitivos). Mantiene al alumno en su zona de desarrollo próximo (~50% acierto). 40 preguntas vs 200. |
| 3 | **DKT** (pyKT) | ✅ Versión "lite" | Diagnóstico granular por especialidad → motor de recomendación curricular. Empieza con un modelo simple (BKT/DKVMN) hasta acumular datos. |
| 4 | **Banco de preguntas + analítica** | ✅ Core | Calibración IRT de ítems. Es el sustrato de los pilares 2 y 3. |
| 6 | **Modelado de fatiga (telemétrico básico)** | ✅ Reglas + heurísticas | Detección pasiva por logs (cadencia de respuesta, errores en tarjetas maduras, conexiones de madrugada). Empieza con reglas, escala a ML. |

### Fase 2 — "El tutor generativo verificado"
| # | Pilar | Por qué se difiere |
|---|-------|---------------------|
| 4 | **Medical RAG** (RAGFlow + BioBERT + BM25 + RRF) | Requiere corpus médico licenciado y calibrado. El riesgo de alucinación exige guardarraíles maduros antes de exponerlo. |
| 5 | **LangGraph multi-agente** (Intent → RAG → NLI Verification → Auto-corrección) | Depende del RAG. El nodo de verificación NLI es la barrera defensiva; debe construirse con cuidado y datos reales. |
| - | **Generación autónoma de ítems MIR** (CoD/CoVe) | Depende de RAG + LangGraph + banco calibrado. Cierra el círculo de evaluación. |
| 6 | **Modelo ML de burnout** (Random Forests/SVM) | Necesita meses de logs reales para entrenar con F1 útil. El MVP usa reglas. |

### Anti-scope (lo que NO hacemos)
- **No** reemplazamos al terapeuta humano ni al médico. El soporte emocional es acompañamiento, no clínica.
- **No** producimos contenido médico original sin fuente oficial trazable (anti-alucinación es ley).
- **No** mostramos rankings comparativos entre alumnos en v1 (perfil "ciego" para romper la competitividad tóxica).
- **No** app nativa en v1 (ver §6: PWA-first).
- **No** integramos con sistemas de academias existentes.

> **NOTA v2**: El anti-scope de "perfil ciego" fue actualizado tras input del usuario. La gamificación social SÍ se incluye, pero con comparaciones **positivas y colaborativas**. El motor principal de motivación es la **auto-comparación** (ver tu mejora vs tu yo del pasado), no la comparación con otros.

---

## 3. Target Users

### Persona principal — "Lucía, la opositora de primera vuelta"
- 24-26 años, recién graduada, presenta el MIR por primera vez.
- Estudia 50-70h/semana, frecuentemente desplazada a una "ciudad burbuja".
- **Dolor:** ansiedad por simulacros, sensación de temario inabarcable, miedo al percentil, aislamiento. Mide su valía personal por la nota semanal.
- **Qué necesita:** saber *qué* estudiar hoy, sentir progreso real, y un examen que la rete sin destruirla.

### Personas secundarias
- **"Daniel, el repetidor"** — segunda/tercera vuelta, atrapado en el *plateau* de las 140 netas. Necesita diagnóstico quirúrgico de sus brechas, no repasar lo que ya domina. **Es el caso de uso donde DKT brilla más.**
- **"Marta, la que compagina"** — trabaja como médico y opositan a la vez. Tiempo escasísimo → FSRS y CAT le devuelven horas netas.
- **(Fase 2) El tutor/academia partner** — usuario B2B que licencia el motor o usa analítica agregada.

---

## 4. Value Proposition

### Diferenciadores vs CTO / AMIR / PROMIR / Mediplus

| Dimensión | Academias tradicionales | MIR EdTech (nosotros) |
|-----------|------------------------|------------------------|
| **Memoria** | SM-2 (1987), "ease hell" | **FSRS-5**, -30% tiempo, error de retención ~4% vs 14% |
| **Simulacros** | Fijos, punitivos, iatrogénicos | **CAT adaptativo**, zona de desarrollo próximo, 40 ítems |
| **Diagnóstico** | Percentil global ciego | **DKT por concepto** — sabe que tu fallo en cardio viene de farmacodinamia |
| **Planificación** | Calendario estático "talla única" | **Currículo dinámico** que redistribuye horas a tus brechas |
| **Salud mental** | Daño normalizado como rito | **Modelado de fatiga predictivo** + perfil ciego anti-comparación |
| **Tutor** | Respuestas genéricas, profes saturados | **(F2) RAG anclado a fuentes oficiales con citas trazables** |
| **Motivación** | Comparación tóxica con cohortes | **Auto-comparación**: ves tu curva de mejora vs tu yo del pasado |
| **Comunidad** | Aislamiento o burbujas de presión | **Grupos colaborativos**, desafíos grupales, kudos positivos |

### Por qué "la app definitiva"
Cada competidor optimiza *una* pieza. PROMIR tiene IA generativa pero sobre metodología de fuerza bruta. Ninguno cierra el bucle **diagnóstico (DKT) → retención (FSRS) → evaluación (CAT) → generación (RAG/LLM) → protección (fatiga) → motivación (auto-mejora visible)**. Nuestra ventaja no es un algoritmo: es la **integración sinérgica** de los seis, donde la salida de cada uno alimenta al siguiente. Esa integración es el foso defensivo difícil de replicar.

---

## 5. Proposed Approach

### Arquitectura de alto nivel

```
┌─────────────────────────────────────────────────────────────┐
│  CLIENTE — PWA (Next.js 15 / React 19 / Tailwind 4)          │
│  Offline-first · Service Workers · IndexedDB · Web Push       │
└───────────────────────────┬─────────────────────────────────┘
                            │ tRPC / REST + WebSocket (SSE)
┌───────────────────────────┴─────────────────────────────────┐
│  BFF / API Gateway (Next.js Route Handlers / Edge)            │
└───────────────────────────┬─────────────────────────────────┘
                            │
┌───────────────────────────┴─────────────────────────────────┐
│  BACKEND ALGORÍTMICO — Python / FastAPI                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌─────────────────┐  │
│  │ FSRS-5   │ │ DKT      │ │ CAT/IRT  │ │ Fatiga (Learning│  │
│  │ py-fsrs  │ │ pyKT     │ │ catsim   │ │ Analytics)      │  │
│  └──────────┘ └──────────┘ └──────────┘ └─────────────────┘  │
│  ┌────────────────────── FASE 2 ─────────────────────────┐   │
│  │ Medical RAG (RAGFlow+BioBERT+BM25+RRF)                 │   │
│  │ LangGraph: Intent→RAG→NLI Verify→Auto-corrección       │   │
│  └────────────────────────────────────────────────────────┘  │
└──────┬───────────────────────┬──────────────────┬───────────┘
       │                       │                  │
┌──────┴──────┐      ┌─────────┴────────┐  ┌──────┴────────┐
│ PostgreSQL  │      │ MongoDB          │  │ Redis (cache, │
│ (+ Timescale│      │ (sesiones RT,    │  │ colas, estado)│
│   + pgvector│      │  presencia)      │  │               │
│  F2)        │      └──────────────────┘  └───────────────┘
└─────────────┘
```

### Stack recomendado (con justificación de frontera)

**Frontend — PWA innovadora, no genérica**
- **Next.js 15 (App Router) + React 19 (React Compiler)** — RSC para hidratar el plan diario; React Compiler elimina memoización manual.
- **Tailwind 4** — design system rápido y consistente.
- **PWA offline-first**: Service Workers + IndexedDB para que FSRS programe y registre repasos **sin conexión**.
- **Estado:** Zustand 5 + validación Zod 4.

**Backend algorítmico — Python / FastAPI**
- Innegociable: las seis librerías clave (py-fsrs, pyKT/PyTorch, catsim, RAGFlow, LangGraph, scikit-learn) son Python.

**Datos**
- **PostgreSQL** + **TimescaleDB** (telemetría) + **pgvector** (F2 RAG)
- **MongoDB** — sesiones colaborativas en tiempo real, presencia
- **Redis** — caché, colas, estado

### UX de frontera (el "10x")
1. **"Hoy" como única pantalla de entrada** — el plan diario que FSRS+DKT calculan.
2. **Simulacro sin trauma** — el CAT muestra progreso de *confianza estimada* (θ), no una nota cruda.
3. **Mapa de conocimiento vivo** — visualización del grafo de especialidades (output de DKT).
4. **"Tu viaje MIR"** — timeline de auto-mejora: "Hace 30 días tu p_mastery en Cardio era 0.45, ahora 0.78".
5. **Semáforo de fatiga** — señal ambiental suave que sugiere descansos.
6. **Grupos colaborativos** — desafíos grupales, kudos, study buddies (no competitivo tóxico).

---

## 6. Key Decisions

| Decisión | Opción elegida | Trade-off |
|----------|----------------|-----------|
| **Multiplataforma** | **PWA web-first** | ✅ Un solo codebase, offline vía SW. ❌ Menos acceso a APIs nativas. → Nativo en fase 3. |
| **Arquitectura backend** | **Servicios Python desacoplados detrás de FastAPI** | ✅ Cada motor escala aislado. ❌ Más complejidad operativa. |
| **Frontend↔Backend** | **BFF en Next.js** que orquesta el backend Python | ✅ Tipado E2E. ❌ Doble hop. |
| **Cold start DKT** | **Arrancar con BKT**, migrar a DKT neuronal al acumular datos | ✅ Producto útil desde día 1. |
| **Tutor LLM** | **Diferido a F2 con NLI obligatorio** | ✅ Seguridad clínica. |
| **Vector DB** | **pgvector → Qdrant si escala** | ✅ Menos infra al inicio. |
| **Sesiones tiempo real** | **MongoDB** (no PostgreSQL) | ✅ Baja latencia escritura, esquema flexible, TTL auto-purge. |
| **Gamificación** | **Auto-comparación + social positiva** | ✅ Motivación sin toxicidad. Motor: tu yo del pasado. |
| **Banco de preguntas** | **Mixto**: UGC médico + fuentes abiertas (exámenes oficiales) | ✅ Automejora IA-first. Médicos añaden preguntas. |

### Modelo de negocio sugerido
- **B2C SaaS freemium**: Free (limitado) → Premium (ilimitado) → Pro (+mentoría).
- **(Futuro) B2B**: licenciar motor a facultades/academias.

---

## 7. Risks & Mitigations (Top 5)

| # | Riesgo | Severidad | Mitigación |
|---|--------|-----------|------------|
| 1 | **Alucinación médica** | 🔴 Crítica | RAG + NLI obligatorio. Diferir tutor a F2. |
| 2 | **Licencias de contenido médico** | 🔴 Crítica | Fuentes de licencia clara (BOE, guías oficiales). Asesoría legal. |
| 3 | **Cold start (DKT + IRT)** | 🟠 Alta | Arrancar con BKT/IRT clásico. Sembrar banco con ítems pre-calibrados. |
| 4 | **GDPR + datos de salud mental** | 🟠 Alta | Privacy-by-design, consentimiento explícito, cifrado, residencia UE. |
| 5 | **Adopción** (opositores conservadores) | 🟠 Alta | Freemium FSRS como gancho. No pedir que abandonen su academia: complemento. |

---

## 8. Success Metrics

### KPIs de producto
- **Retención semanal** hasta el examen
- **Tiempo de estudio recuperado** (-20-30% volumen de repaso)
- **Movimiento del plateau**: % repetidores que superan ~140 netas
- **Salud mental**: descenso de señales de fatiga + NPS de bienestar

### KPIs técnicos
- **FSRS:** error predicción retención ≤ 4%
- **DKT:** AUC predicción siguiente respuesta ≥ 0.70
- **CAT:** converge ≤ 40 ítems con SE ≤ 0.30 en ≥ 90% sesiones
- **Calibración:** ≥ 80% ítems con ≥200 respuestas alcanzan `calibrated`
- **(F2) RAG/NLI:** ~0% afirmaciones no ancladas

---

## 9. Open Questions (RESUELTAS)

1. ✅ **Contenido**: Mixto — banco propio (UGC médico) + fuentes abiertas (exámenes oficiales). Sistema IA-first con automejora.
2. ✅ **Expertise médico**: SÍ — usuario tiene acceso a médicos validadores.
3. **Proveedor LLM (F2)**: Pendiente — MedLM vs GPT-4 vs open-weight. ¿Restricción residencia UE?
4. **Alcance MVP en tiempo**: Pendiente — ¿lanzamos a un ciclo MIR concreto?
5. ✅ **Equipo médico**: Disponible.
6. **Estrategia adopción**: Pendiente — ¿complemento o disrupción frontal?
7. **Datos cold start**: Pendiente — ¿dataset de interacciones para pre-entrenar DKT?
