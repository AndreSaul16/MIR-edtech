from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Billing Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/billing", tags=["billing"])
