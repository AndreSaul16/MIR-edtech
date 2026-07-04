from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR WebXR Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/webxr", tags=["webxr"])

from app.observability import instrument

instrument(app, "webxr-svc")
