# MIR visual

App Android gratuita para preparar el MIR: preguntas oficiales, repaso espaciado y anatomía en 3D. Funciona sin conexión, sin cuenta y sin anuncios.

**[Descargar el APK](https://github.com/AndreSaul16/MIR-edtech/releases)** · [Código de la app](apps/mobile)

| Tu sesión de hoy | Corazón por dentro | Cuerpo completo | Reto |
|---|---|---|---|
| ![Inicio con la sesión del día](apps/mobile/design/capturas/1.1.0/01-inicio.jpg) | ![Corazón cortado en 3D](apps/mobile/design/capturas/1.1.0/07-corazon-corte.jpg) | ![Cuerpo completo en 3D](apps/mobile/design/capturas/1.1.0/11-cuerpo.jpg) | ![Reto de localizar estructuras](apps/mobile/design/capturas/1.1.0/12-reto.jpg) |

- **1050 preguntas oficiales** de los exámenes de 2022 a 2026, con simulacro cronometrado.
- **Repaso espaciado:** lo que fallas vuelve otro día y, cuando hay una pregunta oficial muy parecida, vuelve esa.
- **Atlas 3D:** corazón, cerebro, pulmones, riñón, hígado, ojo y cuerpo completo. Se giran, se separan y se cortan, con lecciones y retos.

## Antes de usarla

- **Es una versión de prueba.** Un médico todavía no ha revisado las lecciones, las parejas de preguntas, los enlaces al 3D ni los temas corregidos a mano. No sirve para diagnosticar.
- Faltan las imágenes de las preguntas 1 a 25 de 2025, porque no aparecen en el portal de Sanidad.
- Android pedirá permiso para instalar una app de fuera de Google Play.
- Necesita Android 8 o posterior. Solo se ha probado en Android 14 (emulador) y en un móvil con Android 17.

## De dónde sale el contenido

- **Preguntas, imágenes y respuestas:** exámenes MIR del [Ministerio de Sanidad](https://fse.sanidad.gob.es/fseweb/datosAnteriores/cuadernosExamen), consultados el 7 de noviembre de 2026 y reutilizados según su [aviso legal](https://www.sanidad.gob.es/avisoLegal/home.htm). Las imágenes están recortadas. El Ministerio no participa en este proyecto ni lo avala.
- **Órganos 3D:** [Human Reference Atlas](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html) (HuBMAP), CC BY 4.0, simplificados y traducidos.
- **Cuerpo completo:** [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), © The Database Center for Life Science, CC BY 4.0, a partir de [human-atlas](https://github.com/ashemag/human-atlas).

¿Has visto un error en una pregunta o en una lección? [Abre un aviso](https://github.com/AndreSaul16/MIR-edtech/issues).

---

El resto del repositorio es la plataforma web **MIR EdTech**, que sigue en desarrollo y no hace falta para usar la app.

# MIR EdTech de Frontera — Plataforma de Preparación Médica IA-First

Este repositorio contiene el monorepo para la plataforma definitiva de preparación del examen MIR, construida bajo una arquitectura de microservicios robusta y características innovadoras de inteligencia artificial y computación espacial.

---

## 🚀 Arquitectura Tecnológica

- **Frontend**: Next.js 15 (App Router) + React 19 (Compiler) + Tailwind 4 + Zustand 5 + Zod 4.
- **Backend**: 20 microservicios desacoplados en Python FastAPI.
- **Bases de Datos**: PostgreSQL 16 + TimescaleDB (Métricas y Repasos) + MongoDB (Sesiones RT) + Redis 7 (Caché & Pub/Sub).
- **IA**: pgvector (Embeddings BioBERT) + LangGraph (Pacientes Virtuales) + DeBERTa-v3 (Validación NLI).
- **3D**: Three.js + WebXR (Computación Espacial).

---

## 🛠️ Inicio Rápido (Desarrollo Local)

### Requisitos Previos
- Docker y Docker Compose instalados.
- Python 3.11+ instalado.
- Node.js 20+ instalado.

### 1. Levantar la Infraestructura de Datos
Para iniciar PostgreSQL, TimescaleDB, MongoDB, Redis y LocalStack en local, simplemente ejecuta:

```bash
make up
```

### 2. Verificar el Estado de los Contenedores
```bash
make status
```

### 3. Detener la Infraestructura
```bash
make down
```

### 4. Limpieza Completa (Eliminar volúmenes de datos)
```bash
make clean
```

---

## 📁 Estructura del Repositorio

```
.
├── .github/workflows/   # Pipelines de Integración Continua (CI)
├── apps/                # Aplicaciones de Frontend (BFF Next.js, etc.)
├── services/            # Microservicios FastAPI (auth, study, tutor, etc.)
├── infra/               # Scripts de base de datos, migraciones y configs
│   └── db/
│       ├── init-scripts/
│       └── migrations/
├── docker-compose.yml   # Orquestación de infraestructura local
├── Makefile             # Atajos de comandos de desarrollo
└── sdd-artifacts-index.md # Índice de especificaciones y diseño SDD
```

---

## 📝 Documentación del Ciclo SDD (Spec-Driven Development)

El proyecto se gestiona bajo el ciclo SDD. Todos los artefactos de diseño, especificaciones técnicas y backlog ágil se encuentran indexados en:
👉 **`sdd-artifacts-index.md`**
