from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Progress Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/progress", tags=["progress"])

from app.observability import instrument

instrument(app, "progress-svc")
