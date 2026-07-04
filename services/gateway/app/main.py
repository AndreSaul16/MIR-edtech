from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import httpx
import os

from app.observability import instrument

app = FastAPI(
    title="MIR API Gateway",
    version="1.0.0",
    description="Punto de entrada unificado y enrutador asíncrono para los microservicios MIR.",
)

# Instrumentación Prometheus: registra /metrics ANTES del proxy catch-all
# para que "/{path:path}" no lo intercepte.
instrument(app, "gateway")

# CORS — en producción, limitar a dominios específicos vía ALLOWED_ORIGINS
_origins = os.getenv("ALLOWED_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mapeo segmento de ruta (api/v1/<segment>) -> (env var, URL por defecto en Docker Compose).
# El segmento coincide con el prefijo que cada microservicio monta en su router.
_ROUTES: dict[str, tuple[str, str]] = {
    "auth": ("AUTH_SVC_URL", "http://auth-svc:8001"),
    "sessions": ("SESSION_SVC_URL", "http://session-svc:8002"),
    "nli": ("NLI_SVC_URL", "http://nli-svc:8003"),
    "algorithm": ("ALGORITHM_SVC_URL", "http://algorithm-svc:8004"),
    "questions": ("QUESTION_SVC_URL", "http://question-bank-svc:8005"),
    "content": ("CONTENT_SVC_URL", "http://content-svc:8006"),
    "progress": ("PROGRESS_SVC_URL", "http://progress-svc:8007"),
    "wearables": ("WEARABLES_SVC_URL", "http://wearables-svc:8008"),
    "gamification": ("GAMIFICATION_SVC_URL", "http://gamification-svc:8009"),
    "notifications": ("NOTIFICATION_SVC_URL", "http://notification-svc:8010"),
    "analytics": ("ANALYTICS_SVC_URL", "http://analytics-svc:8011"),
    "virtual-patient": ("VIRTUAL_PATIENT_SVC_URL", "http://virtual-patient-svc:8012"),
    "webxr": ("WEBXR_SVC_URL", "http://webxr-svc:8013"),
    "billing": ("BILLING_SVC_URL", "http://billing-svc:8014"),
    "study": ("STUDY_SVC_URL", "http://study-svc:8015"),
    "tutor": ("TUTOR_SVC_URL", "http://tutor-svc:8016"),
    "search": ("SEARCH_SVC_URL", "http://search-svc:8017"),
    "media": ("MEDIA_SVC_URL", "http://media-svc:8018"),
    "social": ("SOCIAL_SVC_URL", "http://social-svc:8019"),
    "recommendations": ("RECOMMENDATION_SVC_URL", "http://recommendation-svc:8020"),
    "paths": ("PATH_SVC_URL", "http://path-svc:8021"),
    "calibration": ("CALIBRATION_SVC_URL", "http://calibration-svc:8022"),
    "anatomy": ("ANATOMY_SVC_URL", "http://anatomy-svc:8023"),
    "ai": ("AI_GEN_SVC_URL", "http://ai-gen-svc:8024"),
}


def _target_base(segment: str) -> str | None:
    entry = _ROUTES.get(segment)
    if entry is None:
        return None
    env_var, default = entry
    return os.getenv(env_var, default)


# Cliente HTTP asíncrono global reutilizable (connection pooling).
client = httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=5.0))


@app.on_event("shutdown")
async def shutdown_event() -> None:
    await client.aclose()


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "healthy", "service": "gateway"}


@app.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
)
async def gateway_proxy(request: Request, path: str) -> StreamingResponse:
    """Enruta asíncronamente las peticiones al microservicio destino segun api/v1/<segment>."""
    parts = path.strip("/").split("/")

    if len(parts) < 3 or parts[0] != "api" or parts[1] != "v1":
        if path == "health":
            return {"status": "healthy", "service": "gateway"}  # type: ignore[return-value]
        raise HTTPException(status_code=404, detail="Ruta no soportada por el API Gateway.")

    segment = parts[2]
    target_host = _target_base(segment)
    if target_host is None:
        raise HTTPException(
            status_code=502,
            detail=f"Microservicio '{segment}' no disponible o no configurado.",
        )

    target_url = f"{target_host}/{path}"

    headers = dict(request.headers)
    headers.pop("host", None)
    params = dict(request.query_params)
    body = await request.body()

    try:
        req = client.build_request(
            method=request.method,
            url=target_url,
            headers=headers,
            params=params,
            content=body,
        )
        # stream=True para soportar SSE y streaming de respuestas de IA.
        response = await client.send(req, stream=True)
        return StreamingResponse(
            response.aiter_raw(),
            status_code=response.status_code,
            headers=dict(response.headers),
        )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Error de red al conectar con el microservicio '{segment}': {exc}",
        )
