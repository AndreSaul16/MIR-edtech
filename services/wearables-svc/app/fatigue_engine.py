from datetime import datetime
from pydantic import BaseModel

class FatigueSignal(BaseModel):
    """Calculated fatigue indicators from wearable data."""
    user_id: str
    session_id: str
    hrv_ms: float           # Heart Rate Variability in milliseconds
    resting_hr_bpm: float    # Resting Heart Rate
    current_hr_bpm: float    # Current Heart Rate
    stress_index: float      # 0-100 stress indicator
    fatigue_score: float     # Composite 0-100 fatigue score
    attention_score: float   # 0-100 attention/engagement score
    computed_at: datetime
    recommendation: str      # "continue", "micro_break", "long_break", "stop"

def compute_fatigue(hrv_ms: float, current_hr_bpm: float, resting_hr_bpm: float, stress_index: float) -> FatigueSignal:
    """
    Compute composite fatigue score from wearable biometrics.
    Low HRV + elevated HR + high stress = fatigue.
    """
    # Normalize HRV: higher is better (range typically 20-100ms)
    hrv_score = max(0, min(100, (hrv_ms - 20) / 80 * 100))
    
    # HR elevation from resting
    hr_elevation = max(0, (current_hr_bpm - resting_hr_bpm) / max(resting_hr_bpm, 1) * 100)
    
    # Composite fatigue: weighted average (inverted — lower is more fatigued)
    fatigue_score = max(0, min(100,
        (1 - hrv_score / 100) * 40 +      # 40% weight from HRV
        min(hr_elevation / 50, 1) * 30 +   # 30% weight from HR elevation
        (stress_index / 100) * 30          # 30% weight from stress
    ))
    
    attention_score = max(0, min(100, 100 - fatigue_score))
    
    # Recommendation logic
    if fatigue_score >= 85:
        recommendation = "stop"
    elif fatigue_score >= 70:
        recommendation = "long_break"
    elif fatigue_score >= 50:
        recommendation = "micro_break"
    else:
        recommendation = "continue"
    
    return FatigueSignal(
        user_id="",
        session_id="",
        hrv_ms=hrv_ms,
        resting_hr_bpm=resting_hr_bpm,
        current_hr_bpm=current_hr_bpm,
        stress_index=stress_index,
        fatigue_score=round(fatigue_score, 2),
        attention_score=round(attention_score, 2),
        computed_at=datetime.utcnow(),
        recommendation=recommendation,
    )
