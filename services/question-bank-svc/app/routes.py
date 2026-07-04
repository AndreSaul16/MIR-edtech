from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import List
from app.database import get_db
from app.models import Question
from app.schemas import QuestionCreate, QuestionOut

router = APIRouter()

# /health antes de las rutas parametricas para que /{question_id} no lo intercepte.
@router.get("/health")
async def health():
    return {"status": "ok", "service": "question-bank-svc"}

@router.post("/", response_model=QuestionOut, status_code=201)
async def create_question(question: QuestionCreate, db: AsyncSession = Depends(get_db)):
    db_question = Question(**question.model_dump())
    db.add(db_question)
    await db.commit()
    await db.refresh(db_question)
    return db_question

@router.get("/", response_model=List[QuestionOut])
async def list_questions(
    topic: str = Query(None),
    difficulty_min: float = Query(None),
    difficulty_max: float = Query(None),
    question_type: str = Query(None),
    tags: List[str] = Query(None),
    limit: int = Query(50, le=200),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_db),
):
    query = select(Question).where(Question.is_active == True)
    
    if topic:
        query = query.where(Question.topic == topic)
    if difficulty_min is not None:
        query = query.where(Question.difficulty >= difficulty_min)
    if difficulty_max is not None:
        query = query.where(Question.difficulty <= difficulty_max)
    if question_type:
        query = query.where(Question.question_type == question_type)
    if tags:
        query = query.where(Question.tags.overlap(tags))
    
    query = query.offset(offset).limit(limit)
    result = await db.execute(query)
    return list(result.scalars().all())

@router.get("/{question_id}", response_model=QuestionOut)
async def get_question(question_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Question).where(Question.id == question_id))
    question = result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    return question

@router.put("/{question_id}", response_model=QuestionOut)
async def update_question(question_id: str, update: QuestionCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Question).where(Question.id == question_id))
    question = result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    for key, value in update.model_dump().items():
        setattr(question, key, value)
    await db.commit()
    await db.refresh(question)
    return question

@router.delete("/{question_id}", status_code=204)
async def delete_question(question_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Question).where(Question.id == question_id))
    question = result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    question.is_active = False
    await db.commit()
    return None

@router.get("/search/recommend")
async def recommend_questions(
    topic: str,
    difficulty: float = Query(0.0),
    count: int = Query(5, le=20),
    db: AsyncSession = Depends(get_db),
):
    """Select top questions closest to target difficulty for adaptive quiz generation."""
    query = (
        select(Question)
        .where(Question.is_active == True, Question.topic == topic)
        .order_by(func.abs(Question.difficulty - difficulty))
        .limit(count)
    )
    result = await db.execute(query)
    return list(result.scalars().all())
