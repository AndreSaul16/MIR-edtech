from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, timezone
from typing import Optional

from app.database import get_db
from app.models import Exam, ExamItem, Answer
from app.schemas import (
    ExamCreate,
    ExamOut,
    ExamItemOut,
    ExamStatusOut,
    SubmitAnswer,
    AnswerFeedback,
    ExamStateOut,
    DailyPlan,
    DailyCard,
    QuestionIn,
)
from app.clients import submit_to_algorithm, redis_publisher
from app.config import settings

router = APIRouter()


# --------------------------------------------------------------------------- #
# Pool de preguntas en memoria (solo dev).
#
# Decisión de diseño: study-svc NO tiene aún integración directa con
# question-bank-svc. Para desarrollo/tests, /exam/create selecciona preguntas
# de este pool en memoria filtrando por topic. Alternativamente, el cliente
# puede pasar `questions` en el body y esas tienen prioridad. En producción,
# `QUESTION_POOL` se sustituye por una llamada a question-bank-svc.
# --------------------------------------------------------------------------- #
QUESTION_POOL: list[dict] = [
    {
        "question_id": "q-card-001",
        "topic": "cardiologia",
        "stem": "¿Cuál es el fármaco de primera línea en la insuficiencia cardíaca con FE reducida?",
        "options": [
            {"label": "A", "text": "IECA"},
            {"label": "B", "text": "Digoxina"},
            {"label": "C", "text": "Amiodarona"},
            {"label": "D", "text": "Verapamilo"},
        ],
        "correct_answer": "A",
        "question_type": "mcq",
        "difficulty": -0.3,
        "discrimination": 1.2,
        "explanation": "Los IECA reducen mortalidad en ICFEr.",
    },
    {
        "question_id": "q-card-002",
        "topic": "cardiologia",
        "stem": "El signo de Kussmaul es típico de:",
        "options": [
            {"label": "A", "text": "Pericarditis constrictiva"},
            {"label": "B", "text": "Estenosis mitral"},
            {"label": "C", "text": "Insuficiencia aórtica"},
            {"label": "D", "text": "Prolapso mitral"},
        ],
        "correct_answer": "A",
        "question_type": "mcq",
        "difficulty": 0.4,
        "discrimination": 1.0,
        "explanation": "El signo de Kussmaul aparece en pericarditis constrictiva.",
    },
    {
        "question_id": "q-nefro-001",
        "topic": "nefrologia",
        "stem": "La causa más frecuente de síndrome nefrótico en adultos es:",
        "options": [
            {"label": "A", "text": "Glomeruloesclerosis focal y segmentaria"},
            {"label": "B", "text": "Nefropatía membranosa"},
            {"label": "C", "text": "Enfermedad de cambios mínimos"},
            {"label": "D", "text": "Nefropatía IgA"},
        ],
        "correct_answer": "B",
        "question_type": "mcq",
        "difficulty": 0.2,
        "discrimination": 1.1,
        "explanation": "La nefropatía membranosa es la causa más frecuente en adultos.",
    },
    {
        "question_id": "q-neuro-001",
        "topic": "neurologia",
        "stem": "El tratamiento de elección de la crisis miasténica es:",
        "options": [
            {"label": "A", "text": "Plasmaféresis o inmunoglobulinas"},
            {"label": "B", "text": "Corticoides a dosis bajas"},
            {"label": "C", "text": "Piridostigmina oral"},
            {"label": "D", "text": "Observación"},
        ],
        "correct_answer": "A",
        "question_type": "mcq",
        "difficulty": 0.6,
        "discrimination": 1.3,
        "explanation": "La crisis miasténica requiere plasmaféresis o IgIV.",
    },
]


def select_questions(topics: list[str], num_questions: int) -> list[dict]:
    """Selecciona preguntas del pool en memoria filtrando por topic.

    Si no se indican topics, usa todo el pool. Si el pool no tiene suficientes
    preguntas, cicla sobre las disponibles hasta alcanzar num_questions.
    """
    if topics:
        wanted = {t.lower() for t in topics}
        pool = [q for q in QUESTION_POOL if q["topic"].lower() in wanted]
    else:
        pool = list(QUESTION_POOL)

    if not pool:
        return []

    selected: list[dict] = []
    idx = 0
    while len(selected) < num_questions:
        base = dict(pool[idx % len(pool)])
        # Genera un question_id único por repetición para no colisionar.
        if idx >= len(pool):
            base["question_id"] = f"{base['question_id']}#{idx}"
        selected.append(base)
        idx += 1
    return selected


def _parse_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None
    # La columna answers.next_review es TIMESTAMP WITHOUT TIME ZONE y created_at
    # se genera con datetime.utcnow() (naive). algorithm-svc devuelve el next_review
    # tz-aware (UTC): lo normalizamos a naive-UTC para no mezclar naive/aware, que
    # asyncpg rechaza con DataError.
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


@router.post("/exam/create", response_model=ExamOut, status_code=201)
async def create_exam(payload: ExamCreate, db: AsyncSession = Depends(get_db)):
    if payload.questions:
        raw_questions = [q.model_dump() for q in payload.questions]
    else:
        raw_questions = select_questions(payload.topics, payload.num_questions)

    if not raw_questions:
        raise HTTPException(
            status_code=422,
            detail="No hay preguntas disponibles para los topics indicados.",
        )

    exam = Exam(
        user_id=payload.user_id,
        mode=payload.mode,
        status="in_progress",
        topics=payload.topics,
        num_questions=len(raw_questions),
    )
    db.add(exam)
    await db.flush()  # obtiene exam.id sin cerrar la transacción

    items: list[ExamItem] = []
    for position, q in enumerate(raw_questions):
        item = ExamItem(
            exam_id=exam.id,
            question_id=q["question_id"],
            position=position,
            topic=q["topic"],
            difficulty=q.get("difficulty", 0.0),
            discrimination=q.get("discrimination", 1.0),
            guessing=q.get("guessing", 0.25),
            inattention=q.get("inattention", 0.0),
            question_type=q.get("question_type", "mcq"),
            stem=q["stem"],
            options=q.get("options"),
            correct_answer=q["correct_answer"],
            explanation=q.get("explanation"),
            answered=False,
        )
        items.append(item)
        db.add(item)

    await db.commit()
    for item in items:
        await db.refresh(item)
    await db.refresh(exam)

    return ExamOut(
        exam_id=exam.id,
        user_id=exam.user_id,
        mode=exam.mode,
        status=exam.status,
        topics=list(exam.topics or []),
        num_questions=exam.num_questions,
        created_at=exam.created_at,
        questions=[ExamItemOut.model_validate(i) for i in items],
    )


async def _get_exam(exam_id: str, db: AsyncSession) -> Exam:
    result = await db.execute(select(Exam).where(Exam.id == exam_id))
    exam = result.scalar_one_or_none()
    if not exam:
        raise HTTPException(status_code=404, detail="Examen no encontrado")
    return exam


@router.post("/exam/{exam_id}/submit-answer", response_model=AnswerFeedback)
async def submit_answer(exam_id: str, payload: SubmitAnswer, db: AsyncSession = Depends(get_db)):
    exam = await _get_exam(exam_id, db)
    if exam.status == "paused":
        raise HTTPException(status_code=409, detail="El examen está pausado")

    result = await db.execute(
        select(ExamItem).where(
            ExamItem.id == payload.item_id, ExamItem.exam_id == exam_id
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Ítem del examen no encontrado")

    is_correct = payload.selected_answer.strip().upper() == item.correct_answer.strip().upper()

    # Llamada a algorithm-svc (degradación grácil si no responde).
    algo_payload = {
        "user_id": exam.user_id,
        "skill_id": item.topic,
        "item_id": item.question_id,
        "correct": is_correct,
        "response_time_ms": payload.response_time_ms,
        "item_difficulty": item.difficulty,
        "item_discrimination": item.discrimination,
        "item_guessing": item.guessing,
        "item_inattention": item.inattention,
    }
    algo = await submit_to_algorithm(algo_payload)
    algorithm_available = algo is not None
    algo = algo or {}

    next_review_dt = _parse_dt(algo.get("next_review"))

    answer = Answer(
        user_id=exam.user_id,
        exam_id=exam_id,
        item_id=item.id,
        skill_id=item.topic,
        selected_answer=payload.selected_answer,
        is_correct=is_correct,
        response_time_ms=payload.response_time_ms,
        fsrs_rating=algo.get("rating"),
        stability=algo.get("stability"),
        difficulty=algo.get("difficulty"),
        retrievability=algo.get("retrievability"),
        mastery_probability=algo.get("mastery_probability"),
        updated_ability=algo.get("updated_ability"),
        next_review=next_review_dt,
    )
    db.add(answer)
    item.answered = True
    await db.commit()
    await db.refresh(answer)

    # Publica evento en Redis (degradación grácil).
    await redis_publisher.publish(
        settings.STUDY_EVENTS_CHANNEL,
        {
            "type": "study.answer_recorded",
            "answer_id": answer.id,
            "exam_id": exam_id,
            "user_id": exam.user_id,
            "item_id": item.id,
            "question_id": item.question_id,
            "topic": item.topic,
            "is_correct": is_correct,
            "fsrs_rating": algo.get("rating"),
            "next_review": algo.get("next_review"),
            "timestamp": datetime.utcnow().isoformat(),
        },
    )

    return AnswerFeedback(
        answer_id=answer.id,
        item_id=item.id,
        is_correct=is_correct,
        correct_answer=item.correct_answer,
        explanation=item.explanation,
        fsrs_rating=algo.get("rating"),
        stability=algo.get("stability"),
        difficulty=algo.get("difficulty"),
        retrievability=algo.get("retrievability"),
        mastery_probability=algo.get("mastery_probability"),
        updated_ability=algo.get("updated_ability"),
        recommended_ease=algo.get("recommended_ease"),
        next_review=algo.get("next_review"),
        algorithm_available=algorithm_available,
    )


@router.get("/exam/{exam_id}", response_model=ExamStatusOut)
async def get_exam(exam_id: str, db: AsyncSession = Depends(get_db)):
    exam = await _get_exam(exam_id, db)

    answers_result = await db.execute(select(Answer).where(Answer.exam_id == exam_id))
    answers = list(answers_result.scalars().all())
    answered_count = len(answers)
    correct_count = sum(1 for a in answers if a.is_correct)
    progress_pct = round(answered_count / exam.num_questions * 100, 1) if exam.num_questions else 0.0

    return ExamStatusOut(
        exam_id=exam.id,
        user_id=exam.user_id,
        mode=exam.mode,
        status=exam.status,
        topics=list(exam.topics or []),
        num_questions=exam.num_questions,
        answered_count=answered_count,
        correct_count=correct_count,
        progress_pct=progress_pct,
        created_at=exam.created_at,
        updated_at=exam.updated_at,
    )


@router.post("/exam/{exam_id}/pause", response_model=ExamStateOut)
async def pause_exam(exam_id: str, db: AsyncSession = Depends(get_db)):
    exam = await _get_exam(exam_id, db)
    if exam.status == "completed":
        raise HTTPException(status_code=409, detail="El examen ya está completado")
    exam.status = "paused"
    await db.commit()
    return ExamStateOut(exam_id=exam.id, status=exam.status)


@router.post("/exam/{exam_id}/resume", response_model=ExamStateOut)
async def resume_exam(exam_id: str, db: AsyncSession = Depends(get_db)):
    exam = await _get_exam(exam_id, db)
    if exam.status == "completed":
        raise HTTPException(status_code=409, detail="El examen ya está completado")
    exam.status = "in_progress"
    await db.commit()
    return ExamStateOut(exam_id=exam.id, status=exam.status)


@router.get("/today/{user_id}", response_model=DailyPlan)
async def today_plan(user_id: str, db: AsyncSession = Depends(get_db)):
    now = datetime.utcnow()

    # Repasos FSRS pendientes: respuestas con next_review <= ahora.
    due_result = await db.execute(
        select(Answer)
        .where(
            Answer.user_id == user_id,
            Answer.next_review.is_not(None),
            Answer.next_review <= now,
        )
        .order_by(Answer.next_review)
    )
    due_answers = list(due_result.scalars().all())

    # Dedupe por item_id, quedándonos con la respuesta más reciente.
    seen: dict[str, Answer] = {}
    for a in due_answers:
        prev = seen.get(a.item_id)
        if prev is None or (a.created_at and prev.created_at and a.created_at > prev.created_at):
            seen[a.item_id] = a

    due_reviews = [
        DailyCard(
            item_id=a.item_id,
            exam_id=a.exam_id,
            topic=a.skill_id or "",
            kind="review",
            next_review=a.next_review,
            fsrs_rating=a.fsrs_rating,
        )
        for a in seen.values()
    ]

    # Nuevas: ítems de exámenes del usuario que nunca han sido respondidos.
    new_result = await db.execute(
        select(ExamItem, Exam)
        .join(Exam, ExamItem.exam_id == Exam.id)
        .where(Exam.user_id == user_id, ExamItem.answered.is_(False))
    )
    new_cards = [
        DailyCard(
            item_id=item.id,
            exam_id=item.exam_id,
            topic=item.topic,
            kind="new",
        )
        for item, _exam in new_result.all()
    ]

    return DailyPlan(
        user_id=user_id,
        generated_at=now,
        due_reviews=due_reviews,
        new_cards=new_cards,
        total=len(due_reviews) + len(new_cards),
    )


@router.get("/health")
async def health():
    return {"status": "ok", "service": "study-svc"}
