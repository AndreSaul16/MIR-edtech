from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Algorithm Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/algorithm", tags=["algorithm"])

from app.observability import instrument

instrument(app, "algorithm-svc")
