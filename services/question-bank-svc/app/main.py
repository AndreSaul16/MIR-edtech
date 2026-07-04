from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Question Bank Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/questions", tags=["questions"])

from app.observability import instrument

instrument(app, "question-bank-svc")
