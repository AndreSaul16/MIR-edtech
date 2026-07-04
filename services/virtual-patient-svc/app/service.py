"""Lógica de sesión compartida por los endpoints HTTP y el WebSocket."""

import base64
import copy
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.consultation_graph import ClinicalCase, ConsultationEngine, new_progress
from app.models import ClinicalCase as ClinicalCaseModel, VSPSession, VSPTurn
from app.schemas import StudentMessage
from app.speech import get_stt, get_tts


async def resolve_input(msg: StudentMessage) -> tuple[str, str | None]:
    """Devuelve (content, transcribed). Si viene audio, se transcribe por STT."""
    if msg.content:
        return msg.content, None
    if msg.audio:
        stt = get_stt()
        try:
            raw = msg.audio.encode("utf-8")
            text = await stt.transcribe(raw)
        except Exception:  # noqa: BLE001
            text = ""
        return text, text
    return "", None


async def process_turn(
    db: AsyncSession,
    session: VSPSession,
    case_row: ClinicalCaseModel,
    msg: StudentMessage,
    synth_audio: bool = False,
) -> dict:
    """Avanza un turno en la máquina de estados y persiste el resultado."""
    content, transcribed = await resolve_input(msg)

    case = ClinicalCase.from_orm_row(case_row)
    engine = ConsultationEngine(case)

    # Deep copy: evita aliasar las listas internas del valor cargado por el ORM.
    # Sin esto, mutar in-place las listas anula la detección de cambios de
    # SQLAlchemy sobre la columna JSON y el progreso no se persiste.
    progress = copy.deepcopy(session.progress) if session.progress else new_progress()
    # Garantiza claves aunque el registro sea antiguo.
    for k, default in new_progress().items():
        progress.setdefault(k, default)

    new_state, progress, result = engine.step(
        session.current_state, progress, msg.type, content
    )

    # Persistencia del turno.
    transcript = list(session.transcript or [])
    turn_index = len(transcript)
    transcript.append(
        {
            "index": turn_index,
            "state_in": session.current_state,
            "student_type": msg.type,
            "student_text": content,
            "responder": result.responder,
            "response_text": result.text,
            "state_out": result.state,
        }
    )

    db.add(
        VSPTurn(
            session_id=session.id,
            turn_index=turn_index,
            state=session.current_state,
            student_type=msg.type,
            student_text=content,
            responder=result.responder,
            response_text=result.text,
        )
    )

    session.current_state = new_state
    session.transcript = transcript
    session.progress = progress
    if result.report is not None:
        session.report = result.report
        session.score = result.report["scores"]["overall"]
        session.completed_at = datetime.utcnow()

    await db.commit()
    await db.refresh(session)

    audio_b64 = None
    if synth_audio:
        tts = get_tts()
        audio_bytes = await tts.synthesize(result.text)
        audio_b64 = base64.b64encode(audio_bytes).decode("ascii")

    return {
        "session_id": session.id,
        "state": result.state,
        "responder": result.responder,
        "text": result.text,
        "completed": result.completed,
        "transcribed": transcribed,
        "audio": audio_b64,
        "report": result.report,
    }
