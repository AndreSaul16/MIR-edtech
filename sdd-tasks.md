# SDD Tasks — MIR EdTech de Frontera

Este documento detalla el backlog ágil completo para la implementación de la plataforma MIR EdTech, derivado directamente de las especificaciones (`spec-v1`, `spec-v2`, `spec-v3`) y del documento de diseño arquitectónico (`sdd-design.md`).

El backlog está estructurado en **4 Milestones** incrementales de desarrollo, ordenados por dependencias técnicas y reducción de riesgo.

---

## Estado del Backlog

- **Milestone 1: Core Foundation & Database** (Prioridad: Alta, Estado: Pendiente)
- **Milestone 2: Algorithmic Core** (Prioridad: Alta, Estado: Pendiente)
- **Milestone 3: Product & Gamification** (Prioridad: Media, Estado: Pendiente)
- **Milestone 4: AI & Frontier Features** (Prioridad: Media, Estado: Pendiente)

---

## Milestone 1: Core Foundation & Database
*Objetivo: Establecer la infraestructura base, el BFF (Next.js), las bases de datos (PostgreSQL, TimescaleDB, MongoDB, Redis) y los servicios de infraestructura comunes (Auth, API Gateway, Service Discovery).*

### TICKET-001: Estructura de Repositorio Monorepo y Docker Compose de Infraestructura

**Prioridad**: P0 (Bloqueante)
**Estimación**: L (1-2 días)
**Dependencias**: Ninguna
**Archivos**: `docker-compose.yml` [nuevo], `Makefile` [nuevo], `.github/workflows/ci.yml` [nuevo], `README.md` [modificado]

**Descripción**:
Configurar la estructura del monorepo con soporte para Docker Compose. Se debe levantar la infraestructura de datos local: PostgreSQL 16 con extensión TimescaleDB, MongoDB (réplica set para transacciones), Redis 7 y LocalStack (para simular S3). Configurar el pipeline inicial de CI (Github Actions) para ejecutar tests y linters.

**Criterios de Aceptación**:
- [ ] `docker-compose up -d` levanta PostgreSQL, TimescaleDB, MongoDB, Redis y LocalStack.
- [ ] Scripts de inicialización de base de datos configuran las extensiones necesarias (`timescaledb`, `pg_trgm`, `uuid-ossp`).
- [ ] Pipeline de CI configurado y ejecutándose en pull requests a `main`.

**Definition of Done**:
- [ ] Infraestructura local verificada y documentada.
- [ ] Tests de CI pasan.
- [ ] Linter de Dockerfile y YAML pasa.

---

### TICKET-002: Base de Datos Relacional - Migraciones y Esquema PostgreSQL/TimescaleDB

**Prioridad**: P0 (Bloqueante)
**Estimación**: M (3-8h)
**Dependencias**: TICKET-001
**Archivos**: `infra/db/migrations/` [nuevo], `infra/db/schema.sql` [nuevo]

**Descripción**:
Crear y aplicar las migraciones para el esquema relacional detallado en `database-schema.md`. Esto incluye las tablas de Usuarios, Preguntas (Banco), Sesiones de Examen, Respuestas de Usuario, Historial de Repaso (FSRS), Métricas de Fatiga y Logs de Eventos de Estudio. Convertir la tabla `user_responses` y `study_logs` en hypertablas de TimescaleDB.

**Criterios de Aceptación**:
- [ ] Migraciones aplicadas correctamente sin errores en PostgreSQL 16.
- [ ] Tablas `user_responses` y `study_logs` convertidas en hypertablas utilizando `create_hypertable()`.
- [ ] Índices creados para búsquedas rápidas (ej. `user_id`, `question_id`, timestamps).

**Definition of Done**:
- [ ] Esquema verificado en base de datos local.
- [ ] Script de rollback de migraciones probado y funcional.

---

### TICKET-003: Microservicio de Autenticación y Autorización (`auth-svc`)

**Prioridad**: P0 (Bloqueante)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-002
**Archivos**: `services/auth-svc/` [nuevo]

**Descripción**:
Implementar el microservicio de autenticación en FastAPI. Debe soportar registro, login clásico con Argon2id, login OAuth (Google/Apple), generación de JWT firmados con RS256 (clave privada en el servicio, clave pública expuesta en JWKS), y soporte opcional para MFA (TOTP).

**Criterios de Aceptación**:
- [ ] Endpoint `POST /auth/register` y `POST /auth/login` funcionales con contraseñas hasheadas con Argon2id.
- [ ] Endpoint `GET /auth/.well-known/jwks.json` expone la clave pública.
- [ ] Soporte para roles de usuario (Estudiante, Colaborador Médico, Administrador).
- [ ] Tests unitarios con cobertura > 85%.

**Definition of Done**:
- [ ] Código implementado en Python 3.11+ / FastAPI.
- [ ] Tests unitarios pasan.
- [ ] Typecheck (mypy) y linter (ruff) pasan.

---

### TICKET-004: Next.js BFF (Backend For Frontend) y API Gateway

**Prioridad**: P1 (Alta)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-003
**Archivos**: `apps/web/` [nuevo], `services/gateway/` [nuevo]

**Descripción**:
Configurar el proyecto Next.js 15 (App Router) que actuará como BFF y Gateway. Debe manejar la autenticación del lado del cliente (guardando el JWT en una cookie HttpOnly, Secure, SameSite=Strict), y actuar como proxy reverso/enrutador hacia los microservicios del backend basándose en la ruta de la API.

**Criterios de Aceptación**:
- [ ] Next.js configurado con React 19, Tailwind CSS v4, Zustand 5 y Zod 4.
- [ ] Middleware de Next.js intercepta peticiones e inyecta o valida el JWT de la cookie.
- [ ] Gateway redirige `/api/v1/auth/*` a `auth-svc` de forma transparente.

**Definition of Done**:
- [ ] Aplicación Next.js arranca en local.
- [ ] Rutas protegidas redirigen correctamente a la página de login si no hay sesión.

---

### TICKET-005: Microservicio de Sesiones en Tiempo Real y Colaboración (`session-svc`)

**Prioridad**: P1 (Alta)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-001
**Archivos**: `services/session-svc/` [nuevo]

**Descripción**:
Implementar el microservicio `session-svc` utilizando FastAPI y MongoDB. Este servicio gestiona las sesiones de estudio en tiempo real, salas de examen colaborativas y sincronización de estado de estudio multiusuario mediante WebSockets.

**Criterios de Aceptación**:
- [ ] Endpoint WebSocket `/ws/session/{session_id}` permite la conexión de múltiples estudiantes.
- [ ] Persistencia de estado intermedio de la sesión en MongoDB (colección `active_sessions`).
- [ ] Pub/Sub con Redis para escalar conexiones de WebSockets en múltiples réplicas.

**Definition of Done**:
- [ ] Test de carga básico de WebSockets pasa.
- [ ] Persistencia y transacciones en MongoDB verificadas.

---

## Milestone 2: Algorithmic Core
*Objetivo: Implementar el motor de inteligencia artificial y algoritmos deterministas que calculan el aprendizaje del estudiante (FSRS-5, CAT/IRT, DKT y fatiga).*

### TICKET-006: Microservicio de Repaso Espaciado (`spaced-repetition-svc` - FSRS-5)

**Prioridad**: P0 (Bloqueante)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-002
**Archivos**: `services/spaced-repetition-svc/` [nuevo]

**Descripción**:
Implementar el algoritmo FSRS-5 (Free Spaced Repetition Scheduler v5) utilizando la librería `py-fsrs`. El servicio debe calcular la estabilidad (`S`), dificultad (`D`), retorretención (`R`) y el siguiente intervalo de repaso basado en la respuesta del usuario (Grados 1 a 4). Debe exponer endpoints para programar repasos y actualizar el estado de las tarjetas de estudio.

**Criterios de Aceptación**:
- [ ] Endpoint `POST /fsrs/schedule` calcula el próximo intervalo dado el historial de repasos.
- [ ] Endpoint `POST /fsrs/train` optimiza dinámicamente los pesos FSRS basados en el historial del usuario (TimescaleDB).
- [ ] Integración matemática exacta con las fórmulas de FSRS-5.

**Definition of Done**:
- [ ] Tests unitarios comparan los outputs del servicio con el simulador oficial de FSRS-5.
- [ ] Cobertura de tests > 90%.

---

### TICKET-007: Microservicio de Test Adaptativo (`cat-irt-svc` - CAT / IRT 4PL)

**Prioridad**: P0 (Bloqueante)
**Estimación**: XL (3-5 días)
**Dependencias**: TICKET-002
**Archivos**: `services/cat-irt-svc/` [nuevo]

**Descripción**:
Desarrollar el motor de Test Adaptativo Computarizado (CAT) basado en la Teoría de Respuesta al Ítem (IRT) con el modelo de 4 parámetros (4PL: dificultad, discriminación, pseudoadivinación, inatención). Usar la librería `catsim` o implementar las ecuaciones de estimación de habilidad ($\theta$) mediante Máxima Verosimilitud (MLE) o Bayesiano (EAP/MAP), y el método de selección de ítems por Máxima Información de Fisher (MFI).

**Criterios de Aceptación**:
- [ ] Endpoint `POST /cat/next-question` selecciona la pregunta óptima para el nivel actual de $\theta$ del usuario.
- [ ] Endpoint `POST /cat/update-ability` recalcula $\theta$ y el error estándar de medición (SEM) tras cada respuesta.
- [ ] Criterio de parada configurable (SEM < 0.15 o número máximo de preguntas).

**Definition of Done**:
- [ ] Simulación de 1000 exámenes sintéticos demuestra convergencia matemática del nivel de habilidad estimado ($\theta$).
- [ ] Cobertura de tests matemáticos rigurosa.

---

### TICKET-008: Microservicio de Seguimiento de Conocimiento (`dkt-svc` - Deep Knowledge Tracing)

**Prioridad**: P1 (Alta)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-002
**Archivos**: `services/dkt-svc/` [nuevo]

**Descripción**:
Implementar un modelo simplificado de Deep Knowledge Tracing (DKT) o Bayesian Knowledge Tracing (BKT) para mapear la probabilidad de dominio de cada concepto médico del temario MIR (ej. "Cardiología -> Insuficiencia Cardíaca"). El servicio debe predecir la probabilidad de que el usuario responda correctamente a futuras preguntas de una categoría específica.

**Criterios de Aceptación**:
- [ ] Endpoint `GET /dkt/mastery/{user_id}` devuelve el mapa de calor de dominio del temario (árbol de conceptos).
- [ ] Endpoint `POST /dkt/update` procesa una nueva respuesta y actualiza el tensor de conocimiento del usuario.

**Definition of Done**:
- [ ] El servicio responde en < 50ms para permitir recomendaciones en tiempo real en la UI.

---

### TICKET-009: Microservicio de Detección de Fatiga Cognitiva (`fatigue-svc`)

**Prioridad**: P2 (Media)
**Estimación**: M (3-8h)
**Dependencias**: TICKET-002
**Archivos**: `services/fatigue-svc/` [nuevo]

**Descripción**:
Implementar el microservicio que evalúa el estado de fatiga cognitiva del estudiante basándose en heurísticas y métricas de interacción (tiempo de respuesta por pregunta, tasa de error en racha, hora del día, y datos biométricos de wearables si están disponibles).

**Criterios de Aceptación**:
- [ ] Endpoint `POST /fatigue/evaluate` calcula un índice de fatiga del 0 al 100.
- [ ] Endpoint `POST /fatigue/biometrics` permite la ingesta de datos de sueño (REM, HRV) para ajustar el nivel base de fatiga diaria.
- [ ] Si la fatiga supera el umbral (ej. > 80), genera una recomendación de descanso de forma proactiva.

**Definition of Done**:
- [ ] Tests unitarios cubren las reglas heurísticas y la ingesta de biometría.

---

## Milestone 3: Product & Gamification
*Objetivo: Construir las funcionalidades principales de la aplicación, el flujo de estudio, la colaboración social, la gamificación no tóxica, la facturación y la analítica.*

### TICKET-010: Microservicio de Estudio y Exámenes (`study-svc`)

**Prioridad**: P0 (Bloqueante)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-004, TICKET-005, TICKET-006, TICKET-007
**Archivos**: `services/study-svc/` [nuevo]

**Descripción**:
Implementar el microservicio core de negocio para el flujo de estudio. Orquesta la generación de exámenes personalizados, repasos diarios (FSRS) y exámenes adaptativos (CAT) consumiendo los microservicios algorítmicos. Registra las respuestas en PostgreSQL y publica eventos de respuestas en Redis para otros servicios.

**Criterios de Aceptación**:
- [ ] Endpoint `POST /study/exam/create` genera un examen parametrizado (categorías, número de preguntas, modo tutor/simulacro).
- [ ] Endpoint `POST /study/exam/{exam_id}/submit-answer` registra la respuesta, consulta a `spaced-repetition-svc` si es modo repaso, y actualiza el progreso.
- [ ] Soporte para pausar y reanudar exámenes.

**Definition of Done**:
- [ ] Integración fluida con la base de datos y los servicios algorítmicos.
- [ ] API documentada en Swagger (`/docs`).

---

### TICKET-011: Interfaz de Usuario del Examen y Panel de Estudio (PWA Frontend)

**Prioridad**: P0 (Bloqueante)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-004, TICKET-010
**Archivos**: `apps/web/src/components/exam/` [nuevo], `apps/web/src/pages/study/` [nuevo]

**Descripción**:
Desarrollar la interfaz de usuario del examen en Next.js. Siguiendo la filosofía de `creative-frontend-expert`, la UI debe ser inmersiva, de alto rendimiento y libre de layouts genéricos. Debe contar con modo oscuro, tipografía médica legible, accesibilidad (WCAG 2.1 AA), atajos de teclado para responder rápido, y soporte offline-first (guardado local en IndexedDB si se pierde la conexión).

**Criterios de Aceptación**:
- [ ] Renderizado instantáneo de preguntas con transiciones fluidas.
- [ ] Atajos de teclado (1, 2, 3, 4, 5 para opciones; Enter para confirmar).
- [ ] Sincronización automática con el backend al recuperar la conexión a internet.
- [ ] Puntuación Lighthouse de accesibilidad y rendimiento > 90.

**Definition of Done**:
- [ ] Componentes React 19 limpios, sin `useMemo` innecesarios (React Compiler activo).
- [ ] Interfaz responsive probada en móviles y escritorio.

---

### TICKET-012: Microservicio de Gamificación y Social (`gamification-svc`)

**Prioridad**: P1 (Alta)
**Estimación**: M (3-8h)
**Dependencias**: TICKET-002
**Archivos**: `services/gamification-svc/` [nuevo]

**Descripción**:
Implementar el sistema de gamificación centrado en la auto-comparación positiva (tu "yo" del pasado) y colaboración social, evitando ránkings tóxicos entre estudiantes. Gestiona rachas de estudio, XP, niveles, logros desbloqueables (ej. "Madrugador", "Constancia") y grupos de estudio cooperativos (donde el esfuerzo de todos desbloquea recompensas comunes).

**Criterios de Aceptación**:
- [ ] Endpoint `GET /gamification/profile/{user_id}` devuelve estadísticas de racha, XP y logros.
- [ ] Endpoint `POST /gamification/group/create` crea un grupo cooperativo.
- [ ] No existen tablas ni endpoints de "Leaderboard Global" competitivo por percentiles de acierto directo.

**Definition of Done**:
- [ ] Tests unitarios verifican el cálculo de rachas (teniendo en cuenta días de descanso permitidos).

---

### TICKET-013: Microservicio de Facturación y Suscripciones (`billing-svc`)

**Prioridad**: P2 (Media)
**Estimación**: M (3-8h)
**Dependencias**: TICKET-003
**Archivos**: `services/billing-svc/` [nuevo]

**Descripción**:
Implementar la integración con Stripe para la gestión de suscripciones mensuales, anuales y planes especiales de preparación MIR. Debe manejar Webhooks de Stripe para activar/desactivar el acceso premium del usuario en la base de datos.

**Criterios de Aceptación**:
- [ ] Endpoint `POST /billing/checkout-session` genera la URL de pago de Stripe.
- [ ] Endpoint `POST /billing/webhook` procesa eventos `customer.subscription.created`, `invoice.payment_succeeded`, y `customer.subscription.deleted` de forma transaccional.

**Definition of Done**:
- [ ] Integración probada con Stripe CLI en modo sandbox.

---

## Milestone 4: AI & Frontier Features
*Objetivo: Integrar las características de inteligencia artificial avanzada y tecnologías de vanguardia (RAG, LangGraph, Pacientes Conversacionales por Voz, Modo Commute y Computación Espacial WebXR).*

### TICKET-014: Pipeline de RAG Médico y Microservicio de Tutoría (`tutor-svc`)

**Prioridad**: P1 (Alta)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-001, TICKET-004
**Archivos**: `services/tutor-svc/` [nuevo]

**Descripción**:
Implementar el microservicio `tutor-svc` que gestiona el Tutor de IA conversacional. Debe conectarse a la base de datos vectorial PostgreSQL (`pgvector`) cargada con guías clínicas oficiales (SNS, GEMA, escardio, etc.) procesadas con embeddings BioBERT. Utilizar una estrategia de recuperación híbrida (RAGFlow / BM25 + Dense Embeddings) con Reciprocal Rank Fusion (RRF) y el modelo NLI (DeBERTa-v3) para verificar que la respuesta generada por el LLM no contenga alucinaciones clínicas.

**Criterios de Aceptación**:
- [ ] Endpoint `POST /tutor/ask` recibe una duda de un caso clínico, recupera contexto relevante de la DB vectorial y genera una respuesta fundamentada con citas.
- [ ] El validador NLI bloquea o reformula cualquier respuesta que contradiga la evidencia médica recuperada (Score NLI Contradiction > 0.7).
- [ ] Soporte para streaming de la respuesta mediante Server-Sent Events (SSE).

**Definition of Done**:
- [ ] Pipeline de RAG probado con 50 casos clínicos complejos con cero alucinaciones detectadas.

---

### TICKET-015: Pacientes Virtuales Estandarizados (VSP - Voice AI con LangGraph)

**Prioridad**: P2 (Media)
**Estimación**: XL (3-5 días)
**Dependencias**: TICKET-014
**Archivos**: `services/tutor-svc/agents/` [nuevo], `services/tutor-svc/routes/vsp.py` [nuevo]

**Descripción**:
Desarrollar el simulador de casos clínicos interactivos utilizando LangGraph. El sistema debe instanciar un grafo de agentes donde un agente asume el rol del paciente (con historial clínico, síntomas y personalidad), otro agente simula el laboratorio/radiología, y un tercer agente evalúa las preguntas de anamnesis del estudiante. Integrar APIs de Speech-to-Text (Whisper) y Text-to-Speech (OpenAI/ElevenLabs) para habilitar interacción por voz de baja latencia mediante WebSockets/WebRTC.

**Criterios de Aceptación**:
- [ ] Grafo de LangGraph mantiene el estado de la consulta médica (anamnesis, exploración física, pruebas complementarias, diagnóstico).
- [ ] Conexión WebSocket `/ws/vsp/session` procesa audio en tiempo real, realiza STT, ejecuta el turno en LangGraph, realiza TTS, y devuelve el audio de respuesta.
- [ ] Al finalizar, genera un reporte detallado con el feedback constructivo del desempeño diagnóstico del estudiante.

**Definition of Done**:
- [ ] Simulación completa de una consulta médica por voz probada de extremo a extremo.

---

### TICKET-016: Modo Commute Híbrido (Estudio Manos Libres con Validación NLI)

**Prioridad**: P2 (Media)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-010, TICKET-014
**Archivos**: `services/study-svc/routes/commute.py` [nuevo], `apps/web/src/pages/commute/` [nuevo]

**Descripción**:
Implementar la interfaz y el backend para el "Commute Mode" Híbrido. La aplicación lee el caso clínico y las opciones por TTS. El usuario puede responder por voz (STT) o escribiendo texto libre en una UI minimalista de pantalla completa. El backend procesa este input libre y usa el modelo NLI (DeBERTa-v3-large-mnli) para determinar si la respuesta libre implica lógicamente la opción correcta del examen, sin requerir coincidencia exacta de palabras.

**Criterios de Aceptación**:
- [ ] Interfaz de usuario adaptada a "pantalla bloqueada/bolsillo" con controles táctiles gigantes.
- [ ] El motor NLI clasifica correctamente respuestas libres complejas (ej. "darle bloqueadores de canales de calcio" -> equivale a "Nifedipino").
- [ ] Transición fluida entre modo voz y modo texto en la UI.

**Definition of Done**:
- [ ] Suite de pruebas unitarias con 100 respuestas libres coloquiales de estudiantes médicos validadas contra las opciones correctas.

---

### TICKET-017: Spatial Computing (Visualización de Anatomía 3D en WebXR)

**Prioridad**: P3 (Baja)
**Estimación**: L (1-2 días)
**Dependencias**: TICKET-011
**Archivos**: `apps/web/src/components/anatomy/` [nuevo], `apps/web/src/pages/anatomy/` [nuevo]

**Descripción**:
Habilitar soporte de computación espacial (WebXR) en el visor de anatomía 3D. Utilizar `@react-three/fiber` y `@react-three/xr` para permitir al estudiante proyectar el modelo anatómico 3D (ej. corazón, polígono de Willis) en su espacio físico mediante Realidad Aumentada (passthrough) si accede desde un dispositivo compatible (ej. Meta Quest 3, Apple Vision Pro, o smartphone con ARCore).

**Criterios de Aceptación**:
- [ ] Botón "Entrar en VR/AR" visible en dispositivos compatibles con WebXR.
- [ ] El modelo 3D se puede rotar, escalar y posicionar en el espacio físico real mediante gestos o controladores.
- [ ] Los tooltips y etiquetas anatómicas flotan en el espacio 3D de forma legible.
- [ ] Optimización de assets glTF mediante Draco compression para evitar caídas de frames (mínimo 60 FPS estables).

**Definition of Done**:
- [ ] Visor WebXR probado en emulador y dispositivo real.
- [ ] No hay fugas de memoria ni pérdida de contexto WebGL al entrar y salir del modo XR.

---

## Patrones de Código y Calidad (Definition of Done General)

Todos los tickets de desarrollo deben cumplir estrictamente con los siguientes estándares antes de considerarse finalizados:

1. **TypeScript Estricto**: Cero uso de `any`, tipado estricto de props, estados y respuestas de API.
2. **FastAPI Robusto**: Tipado estricto con Pydantic v2, inyección de dependencias (`Depends`), control de excepciones global y documentación OpenAPI automática.
3. **Pruebas Automatizadas**: Cobertura mínima del 80% en backend (pytest) y frontend (Jest/Playwright).
4. **Seguridad**: Validación de inputs con Zod/Pydantic, sanitización de queries para evitar inyecciones, almacenamiento seguro de secretos (no en el código) y cabeceras de seguridad HTTP configuradas en el Gateway.
5. **Rendimiento**: Tiempos de respuesta de API < 100ms para endpoints transaccionales, y renderizado frontend optimizado (React Compiler, lazy loading de componentes pesados y compresión Draco de modelos 3D).
