from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.database import connect_to_mongo, close_mongo_connection
from app.redis_pubsub import redis_pubsub
from app.routes import router

@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_to_mongo()
    await redis_pubsub.connect()
    yield
    await close_mongo_connection()
    await redis_pubsub.disconnect()

app = FastAPI(title="MIR Session Service", version="0.1.0", lifespan=lifespan)
app.include_router(router, prefix="/api/v1/sessions", tags=["sessions"])
