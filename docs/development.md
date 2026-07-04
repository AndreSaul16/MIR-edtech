# Guía de desarrollo local

## Requisitos

| Herramienta | Versión usada en verify-3 | Notas |
|---|---|---|
| Podman | 4.9.3 (rootless) | No hay Docker en el entorno de referencia (WSL2). `podman-compose` 1.6.0 |
| Python | 3.11+ (verificado con 3.12.3) | Un `.venv` por repo, no global |
| Node.js | 20+ (verificado con v24.16.0) | Para `apps/web` |
| PostgreSQL | vía imagen `timescale/timescaledb-ha:pg16` | Ver gotcha #2 abajo |
| MongoDB | 7.0, replica set `rs0` | Ver gotcha #3 abajo |
| Redis | 7-alpine | — |

## Entorno Python — venv obligatorio (PEP 668)

Debian/Ubuntu (y por tanto WSL2) marcan el Python del sistema como
`externally-managed-environment` (PEP 668): `pip install` fuera de un venv falla. Por
eso todo el repo asume un único `.venv` en la raíz:

```bash
python3 -m venv .venv
source .venv/bin/activate
for svc in services/*/; do pip install -r "$svc/requirements.txt"; done
pip install podman-compose
```

Los scripts (`scripts/dev-up.sh`) invocan directamente
`"$ROOT/.venv/bin/uvicorn"` — no dependen de que el venv esté activado en el shell
que los lanza.

## Infra en Podman rootless — gotchas conocidos

1. **Imagen de PostgreSQL**: `timescale/timescaledb:latest-pg16` (la del
   `docker-compose.yml` original, pensado para Docker) **no incluye pgvector**. La
   infra real (`deploy/podman/infra-compose.yml`) usa
   `timescale/timescaledb-ha:pg16`, que sí trae TimescaleDB 2.28 + pgvector 0.8.3.
   Si cambias de imagen, comprueba `CREATE EXTENSION vector;` antes de asumir que
   existe.
2. **MongoDB replica set en rootless**: `rs.initiate()` debe apuntar a
   `localhost:27017` (no al nombre de host del contenedor) para que los servicios
   que corren en el host —no containerizados— resuelvan el miembro del replica set.
   Ver `scripts/dev-up.sh::infra_up()`.
3. **Los 25 microservicios NO se containerizan** en este flujo de desarrollo: corren
   con `uvicorn` desde `.venv` en el host, apuntando a `localhost` para hablar con la
   infra en contenedores. Esto es deliberado (evita rebuilds de imagen en cada
   cambio) — para producción, ver `deploy/k8s/` y `deploy/helm/`.
4. **PostgreSQL extensions**: `vector`, `timescaledb`, `uuid-ossp`, `citext` se crean
   explícitamente en `dev-up.sh` tras el arranque — no vienen precargadas por el
   `init-scripts` de Docker Compose clásico.

## Flujo de trabajo

```bash
source .venv/bin/activate

bash scripts/dev-up.sh            # infra podman + migraciones + 11 servicios core
bash scripts/health-check.sh      # smoke de /health, 11/11 esperado
bash scripts/smoke-e2e.sh         # flujo de usuario real end-to-end, 10/10 esperado
bash scripts/dev-down.sh          # para servicios + infra

scripts/dev-up.sh infra           # solo infra (para iterar un servicio a mano)
scripts/restart-svc.sh <nombre>   # reinicia un solo servicio uvicorn
scripts/db-migrate.sh status      # migraciones aplicadas / pendientes
```

### Tests

Cada servicio es un paquete de tests independiente (pytest sobre SQLite in-memory,
no contra PostgreSQL real salvo el test marcado `@pytest.mark.integration` de
`tutor-svc`, que sí valida contra pgvector real si la infra está arriba):

```bash
cd services/<servicio> && python -m pytest -q
```

Suite global de referencia (verify-3): **270 tests, 0 fallos, en 25 servicios**.
Frontend: `cd apps/web && npx tsc --noEmit` limpio.

### Frontend

```bash
cd apps/web
npm install
npm run dev          # http://localhost:3000, requiere gateway en :8000
```

## Convenciones

- **Estructura por servicio**: `services/<nombre>-svc/app/{main,config,models,routes}.py`
  + `app/tests/`. El `gateway` es la única excepción histórica (tenía un `main.py`
  duplicado en la raíz; ver nota en `sdd-archive.md`).
- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/) en
  español (`feat(algorithm): ...`, `fix(gateway): ...`, `docs: ...`, `chore: ...`).
  Sin atribución de IA en los mensajes.
- **Env vars por servicio**: cada `app/config.py` usa `pydantic-settings`; los
  backends intercambiables (ver [`services.md`](services.md#cómo-activar-los-modelos-reales-env-swappable))
  siguen el patrón `<FEATURE>_BACKEND=<fallback>|<real>`.
- **Migraciones**: SQL numerado en `infra/db/migrations/NNNNNN_*.{up,down}.sql`,
  aplicado con `scripts/db-migrate.sh`. Los servicios nuevos que aún usan
  `create_all()` en su `lifespan` (patrón de desarrollo rápido) deben migrar sus
  tablas a un número de migración centralizado antes de producción — ver
  [`pending.md`](pending.md).
