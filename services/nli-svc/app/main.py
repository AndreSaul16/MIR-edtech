from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR NLI Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/nli", tags=["nli"])

from app.observability import instrument

instrument(app, "nli-svc")
