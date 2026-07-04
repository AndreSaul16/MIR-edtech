from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="MIR Virtual Patient Service", version="0.1.0")
app.include_router(router, prefix="/api/v1/virtual-patient", tags=["virtual-patient"])
