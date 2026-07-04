-- Habilitar la extensión de TimescaleDB
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;

-- Crear la base de datos si no existe (normalmente ya creada por postgres docker container)
-- Pero aseguramos extensiones críticas adicionales
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Nota: Este script se ejecuta al arrancar el contenedor de Docker para asegurar que TimescaleDB
-- esté cargado y listo antes de que Alembic o las migraciones SQL apliquen el esquema.
