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
