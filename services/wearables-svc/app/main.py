from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Wearables Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/wearables", tags=["wearables"])

from app.observability import instrument

instrument(app, "wearables-svc")
