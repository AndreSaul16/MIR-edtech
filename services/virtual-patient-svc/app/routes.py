from fastapi import APIRouter, HTTPException, Query
from typing import List
from app.simulations import SIMULATIONS, SimulationManifest, SimulationType, Difficulty, AnatomyRegion

router = APIRouter()

@router.get("/", response_model=List[SimulationManifest])
async def list_simulations(
    sim_type: SimulationType = Query(None),
    difficulty: Difficulty = Query(None),
    region: AnatomyRegion = Query(None),
):
    sims = SIMULATIONS
    if sim_type:
        sims = [s for s in sims if s.type == sim_type]
    if difficulty:
        sims = [s for s in sims if s.difficulty == difficulty]
    if region:
        sims = [s for s in sims if s.region == region]
    return sims

@router.get("/{sim_id}", response_model=SimulationManifest)
async def get_simulation(sim_id: str):
    for sim in SIMULATIONS:
        if sim.sim_id == sim_id:
            return sim
    raise HTTPException(status_code=404, detail="Simulación no encontrada")

class SimulationState(BaseModel):
    sim_id: str
    user_id: str
    current_step: int = 0
    total_steps: int = 0
    decisions_made: list[dict] = []
    score: float = 0.0
    completed: bool = False

# In-memory session state
from pydantic import BaseModel
active_sessions: dict[str, SimulationState] = {}

@router.post("/{sim_id}/start", response_model=SimulationState)
async def start_simulation(sim_id: str, user_id: str = Query(...)):
    sim = next((s for s in SIMULATIONS if s.sim_id == sim_id), None)
    if not sim:
        raise HTTPException(status_code=404, detail="Simulación no encontrada")
    
    session_key = f"{user_id}:{sim_id}"
    state = SimulationState(
        sim_id=sim_id,
        user_id=user_id,
        total_steps=3,  # simplified
    )
    active_sessions[session_key] = state
    return state

@router.post("/{sim_id}/decide", response_model=SimulationState)
async def submit_decision(
    sim_id: str,
    user_id: str = Query(...),
    decision: str = Query(...),
    is_correct: bool = Query(...),
):
    session_key = f"{user_id}:{sim_id}"
    state = active_sessions.get(session_key)
    if not state:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    
    state.decisions_made.append({"step": state.current_step, "decision": decision, "correct": is_correct})
    state.score = sum(1 for d in state.decisions_made if d["correct"]) / max(len(state.decisions_made), 1) * 100
    state.current_step += 1
    
    if state.current_step >= state.total_steps:
        state.completed = True
    
    return state

@router.get("/health")
async def health():
    return {"status": "ok", "service": "virtual-patient-svc", "simulations_available": len(SIMULATIONS)}
