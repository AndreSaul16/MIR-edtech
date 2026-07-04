from typing import List

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.consultation_graph import USING_LANGGRAPH, ConsultationState
from app.database import get_db
from app.models import ClinicalCase, VSPSession
from app.redis_pubsub import redis_presence
from app.schemas import (
    ClinicalCaseCreate,
    ClinicalCaseOut,
    SessionCreate,
    SessionOut,
    StudentMessage,
    TurnResponse,
)
from app.service import process_turn
from app.speech import get_stt, get_tts

router = APIRouter()


@router.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "virtual-patient-svc",
        "consultation_backend": "langgraph" if USING_LANGGRAPH else "fallback-state-machine",
        "stt_backend": get_stt().backend,
        "tts_backend": get_tts().backend,
        "redis_available": redis_presence.available,
    }


# --------------------------- Casos clínicos --------------------------------

@router.post("/cases", response_model=ClinicalCaseOut, status_code=201)
async def create_case(payload: ClinicalCaseCreate, db: AsyncSession = Depends(get_db)):
    case = ClinicalCase(**payload.model_dump())
    db.add(case)
    await db.commit()
    await db.refresh(case)
    return case


@router.get("/cases", response_model=List[ClinicalCaseOut])
async def list_cases(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(ClinicalCase))).scalars().all()
    return rows


# ------------------------------ Sesiones -----------------------------------

async def _get_session(db: AsyncSession, session_id: str) -> VSPSession:
    session = (
        await db.execute(select(VSPSession).where(VSPSession.id == session_id))
    ).scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    return session


async def _get_case(db: AsyncSession, case_id: str) -> ClinicalCase:
    case = (
        await db.execute(select(ClinicalCase).where(ClinicalCase.id == case_id))
    ).scalar_one_or_none()
    if case is None:
        raise HTTPException(status_code=404, detail="Caso clínico no encontrado")
    return case


@router.post("/sessions", response_model=SessionOut, status_code=201)
async def create_session(payload: SessionCreate, db: AsyncSession = Depends(get_db)):
    await _get_case(db, payload.case_id)  # valida existencia
    session = VSPSession(
        case_id=payload.case_id,
        user_id=payload.user_id,
        current_state=ConsultationState.ANAMNESIS.value,
        transcript=[],
        progress={"asked": [], "explorations": [], "tests": [], "diagnosis": ""},
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    await redis_presence.publish(
        f"vsp:session:{session.id}", {"event": "started", "user_id": session.user_id}
    )
    return session


@router.get("/sessions/{session_id}", response_model=SessionOut)
async def get_session(session_id: str, db: AsyncSession = Depends(get_db)):
    return await _get_session(db, session_id)


@router.post("/sessions/{session_id}/message", response_model=TurnResponse)
async def send_message(
    session_id: str, msg: StudentMessage, db: AsyncSession = Depends(get_db)
):
    session = await _get_session(db, session_id)
    case = await _get_case(db, session.case_id)
    result = await process_turn(db, session, case, msg, synth_audio=False)
    await redis_presence.publish(
        f"vsp:session:{session_id}",
        {"event": "turn", "state": result["state"], "responder": result["responder"]},
    )
    return result


@router.get("/sessions/{session_id}/report")
async def get_report(session_id: str, db: AsyncSession = Depends(get_db)):
    session = await _get_session(db, session_id)
    if session.report is None:
        raise HTTPException(
            status_code=409,
            detail="La consulta aún no ha finalizado. Emite un diagnóstico para "
            "generar el reporte.",
        )
    return {
        "session_id": session.id,
        "case_id": session.case_id,
        "user_id": session.user_id,
        "score": session.score,
        "report": session.report,
        "transcript": session.transcript,
    }


# ----------------------------- WebSocket -----------------------------------

@router.websocket("/ws/session/{session_id}")
async def ws_session(websocket: WebSocket, session_id: str):
    await websocket.accept()

    # get_db es un generador async — lo consumimos manualmente para el WS.
    db_gen = get_db()
    db: AsyncSession = await db_gen.__anext__()
    try:
        session = (
            await db.execute(select(VSPSession).where(VSPSession.id == session_id))
        ).scalar_one_or_none()
        if session is None:
            await websocket.send_json({"error": "Sesión no encontrada"})
            await websocket.close()
            return

        await redis_presence.publish(
            f"vsp:session:{session_id}", {"event": "ws_connected"}
        )
        await websocket.send_json(
            {"state": session.current_state, "responder": "system", "text": "Consulta lista."}
        )

        while True:
            data = await websocket.receive_json()
            msg = StudentMessage(**data)
            case = (
                await db.execute(
                    select(ClinicalCase).where(ClinicalCase.id == session.case_id)
                )
            ).scalar_one()
            result = await process_turn(db, session, case, msg, synth_audio=True)
            await redis_presence.publish(
                f"vsp:session:{session_id}",
                {"event": "turn", "state": result["state"]},
            )
            await websocket.send_json(result)
            if result["completed"]:
                break
    except WebSocketDisconnect:
        pass
    finally:
        await redis_presence.publish(
            f"vsp:session:{session_id}", {"event": "ws_disconnected"}
        )
        try:
            await db_gen.aclose()
        except Exception:  # noqa: BLE001
            pass
