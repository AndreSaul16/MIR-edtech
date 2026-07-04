from fastapi import FastAPI, Request, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import httpx
import os

app = FastAPI(
    title="MIR API Gateway",
    version="1.0.0",
    description="Punto de entrada unificado y enrutador asíncrono para los microservicios MIR."
)

# Configurar CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # En producción, limitar a dominios específicos
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mapeo de microservicios (nombres de servicios en Docker compose o localhost)
MICROSERVICES = {
    "auth": os.getenv("AUTH_SERVICE_URL", "http://auth-svc:8000"),
    "study": os.getenv("STUDY_SERVICE_URL", "http://study-svc:8000"),
    "tutor": os.getenv("TUTOR_SERVICE_URL", "http://tutor-svc:8000"),
    "session": os.getenv("SESSION_SERVICE_URL", "http://session-svc:8000"),
    "cat": os.getenv("CAT_SERVICE_URL", "http://cat-irt-svc:8000"),
    "fsrs": os.getenv("FSRS_SERVICE_URL", "http://spaced-repetition-svc:8000"),
    "fatigue": os.getenv("FATIGUE_SERVICE_URL", "http://fatigue-svc:8000"),
}

# Inicializar un cliente HTTP asíncrono global para reutilizar conexiones (pooling)
client = httpx.AsyncClient()

@app.on_event("shutdown")
async def shutdown_event():
    await client.close()

@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
async def gateway_proxy(request: Request, path: str):
    """Enruta asíncronamente las peticiones al microservicio correspondiente basándose en el prefijo de la ruta."""
    
    # Analizar la ruta para determinar el microservicio destino
    # Esperamos rutas como: api/v1/auth/login, api/v1/study/exam/create, etc.
    parts = path.strip("/").split("/")
    
    if len(parts) < 3 or parts[0] != "api" or parts[1] != "v1":
        # Comprobar si es un health check directo al gateway
        if path == "health":
            return {"status": "healthy", "service": "API Gateway"}
        raise HTTPException(status_code=404, detail="Ruta no soportada por el API Gateway.")
    
    service_key = parts[2] # ej. "auth", "study", "tutor"
    
    if service_key not in MICROSERVICES:
        raise HTTPException(status_code=502, detail=f"Microservicio '{service_key}' no disponible o no configurado.")
    
    target_host = MICROSERVICES[service_key]
    
    # Construir la URL destino
    # Conservamos el path a partir de api/v1/
    target_url = f"{target_host}/{path}"
    
    # Preparar cabeceras y parámetros de búsqueda de la petición original
    headers = dict(request.headers)
    # Eliminar Host para evitar conflictos con el servidor destino
    headers.pop("host", None)
    
    params = dict(request.query_params)
    
    # Leer el cuerpo de la petición si existe
    body = await request.body()
    
    try:
        # Realizar la petición asíncrona al microservicio destino
        # Usamos stream=True para soportar Server-Sent Events (SSE) y streaming de respuestas de IA
        req = client.build_request(
            method=request.method,
            url=target_url,
            headers=headers,
            params=params,
            content=body
        )
        
        response = await client.send(req, stream=True)
        
        # Retornar la respuesta como un streaming transparente
        return StreamingResponse(
            response.aiter_raw(),
            status_code=response.status_code,
            headers=dict(response.headers)
        )
        
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Error de red al conectar con el microservicio '{service_key}': {str(exc)}"
        )
