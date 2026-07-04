from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from datetime import datetime
from app.fatigue_engine import compute_fatigue, FatigueSignal

router = APIRouter()

class WearableDataPayload(BaseModel):
    user_id: str
    session_id: str
    hrv_ms: float = Field(..., gt=0, le=200)
    current_hr_bpm: float = Field(..., gt=0, le=250)
    resting_hr_bpm: float = Field(..., gt=0, le=150)
    stress_index: float = Field(..., ge=0, le=100)
    device_type: str = "generic"

class WearableHealthResponse(BaseModel):
    user_id: str
    session_id: str
    fatigue_score: float
    attention_score: float
    recommendation: str
    timestamp: str

@router.post("/ingest", response_model=WearableHealthResponse)
async def ingest_wearable_data(payload: WearableDataPayload):
    signal = compute_fatigue(
        hrv_ms=payload.hrv_ms,
        current_hr_bpm=payload.current_hr_bpm,
        resting_hr_bpm=payload.resting_hr_bpm,
        stress_index=payload.stress_index,
    )
    signal.user_id = payload.user_id
    signal.session_id = payload.session_id
    signal.device_type = payload.device_type
    
    return WearableHealthResponse(
        user_id=signal.user_id,
        session_id=signal.session_id,
        fatigue_score=signal.fatigue_score,
        attention_score=signal.attention_score,
        recommendation=signal.recommendation,
        timestamp=signal.computed_at.isoformat(),
    )

@router.get("/forecast/{user_id}")
async def get_fatigue_forecast(user_id: str):
    """Simple forecast endpoint — returns recommended break schedule."""
    return {
        "user_id": user_id,
        "recommended_break_every_minutes": 25,
        "micro_break_duration_seconds": 30,
        "long_break_duration_minutes": 5,
        "pomodoro_cycles_before_long_break": 4,
    }

@router.get("/health")
async def health():
    return {"status": "ok", "service": "wearables-svc"}
