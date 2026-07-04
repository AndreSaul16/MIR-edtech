from fastapi import APIRouter, HTTPException, Query
from typing import List
from uuid import uuid4
from datetime import datetime
from app.scenes import XR_SCENES, XRSceneManifest, XRMode, XRSceneType, XRSessionState

router = APIRouter()
active_xr_sessions: dict[str, XRSessionState] = {}

@router.get("/scenes", response_model=List[XRSceneManifest])
async def list_scenes(
    mode: XRMode = Query(None),
    scene_type: XRSceneType = Query(None),
):
    scenes = XR_SCENES
    if mode:
        scenes = [s for s in scenes if mode in s.supported_modes]
    if scene_type:
        scenes = [s for s in scenes if s.type == scene_type]
    return scenes

@router.get("/scenes/{scene_id}", response_model=XRSceneManifest)
async def get_scene(scene_id: str):
    for scene in XR_SCENES:
        if scene.scene_id == scene_id:
            return scene
    raise HTTPException(status_code=404, detail="Escena XR no encontrada")

@router.post("/sessions/start", response_model=XRSessionState)
async def start_xr_session(user_id: str, scene_id: str, mode: XRMode = XRMode.VR):
    scene = next((s for s in XR_SCENES if s.scene_id == scene_id), None)
    if not scene:
        raise HTTPException(status_code=404, detail="Escena no encontrada")
    
    if mode not in scene.supported_modes:
        raise HTTPException(status_code=400, detail=f"Modo {mode} no soportado para esta escena. Modos: {scene.supported_modes}")
    
    session_id = str(uuid4())
    state = XRSessionState(
        session_id=session_id,
        user_id=user_id,
        scene_id=scene_id,
        mode=mode,
        started_at=datetime.utcnow().isoformat(),
    )
    active_xr_sessions[session_id] = state
    return state

@router.put("/sessions/{session_id}/progress")
async def update_progress(session_id: str, progress_percent: float = Query(..., ge=0, le=100)):
    state = active_xr_sessions.get(session_id)
    if not state:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    state.progress_percent = progress_percent
    if progress_percent >= 100:
        state.active = False
    return state

@router.post("/sessions/{session_id}/interact")
async def record_interaction(session_id: str, action: str = Query(...), target: str = Query(None)):
    state = active_xr_sessions.get(session_id)
    if not state:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    
    state.interactions.append({
        "action": action,
        "target": target,
        "timestamp": datetime.utcnow().isoformat(),
    })
    return {"total_interactions": len(state.interactions)}

@router.get("/sessions/{session_id}", response_model=XRSessionState)
async def get_session(session_id: str):
    state = active_xr_sessions.get(session_id)
    if not state:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    return state

@router.get("/device-check")
async def check_device_capabilities():
    """Return minimum requirements for XR experiences."""
    return {
        "vr": {
            "min_gpu": "equivalent_gtx_1060",
            "min_ram_mb": 4096,
            "recommended_headsets": ["Meta Quest 3", "Meta Quest 2", "HTC Vive", "Valve Index"],
            "browser_support": ["Chrome 90+", "Edge 90+", "Firefox Reality"],
            "webxr_api": "WebXR Device API 1.1",
        },
        "ar": {
            "min_ram_mb": 2048,
            "camera_required": True,
            "browser_support": ["Chrome 90+ (Android)", "Safari 15+ (iOS)"],
            "webxr_api": "WebXR AR Module",
        },
    }

@router.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "webxr-svc",
        "active_sessions": len(active_xr_sessions),
    }
