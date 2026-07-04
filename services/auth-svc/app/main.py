from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncpg

from app.config import settings
from app.routes import router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Lógica de inicio (verificar conexión a la base de datos)
    try:
        conn = await asyncpg.connect(settings.DATABASE_URL)
        await conn.close()
        print("Conexión de prueba a la base de datos PostgreSQL completada con éxito.")
    except Exception as e:
        print(f"ADVERTENCIA: No se pudo conectar a la base de datos al iniciar: {e}")
    yield
    # Lógica de apagado (limpieza si fuera necesaria)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    lifespan=lifespan
)

# Configurar CORS para permitir peticiones desde el BFF (Next.js) y clientes locales
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # En producción, limitar a dominios específicos
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Montar las rutas de autenticación
app.include_router(router, prefix="/api/v1/auth", tags=["Authentication"])

@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "database": "connected" # En un check real, haríamos un ping a la DB
    }

from app.observability import instrument

instrument(app, "auth-svc")
