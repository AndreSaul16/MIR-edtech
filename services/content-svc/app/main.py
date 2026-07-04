from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Content Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/content", tags=["content"])

from app.observability import instrument

instrument(app, "content-svc")
