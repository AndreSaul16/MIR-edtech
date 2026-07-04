import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import pgvector_store
from app.config import settings
from app.database import get_db
from app.graph import run_tutor_graph
from app.llm import get_llm_provider
from app.models import RagChunk, TutorConversation, TutorFeedback, TutorMessage
from app.retrieval import HybridRetriever
from app.schemas import (
    ConversationCreate,
    ConversationOut,
    DocumentIngest,
    DocumentIngestOut,
    FeedbackCreate,
    FeedbackOut,
    MessageCreate,
    MessageOut,
)
from app.seed import ingest_document

router = APIRouter()


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


@router.post("/conversations", response_model=ConversationOut, status_code=201)
async def create_conversation(body: ConversationCreate, db: AsyncSession = Depends(get_db)):
    conv = TutorConversation(user_id=body.user_id, title=body.title)
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return conv


@router.get("/conversations", response_model=List[ConversationOut])
async def list_conversations(
    user_id: Optional[str] = Query(None), db: AsyncSession = Depends(get_db)
):
    query = select(TutorConversation).order_by(TutorConversation.created_at.desc())
    if user_id:
        query = query.where(TutorConversation.user_id == user_id)
    result = await db.execute(query)
    return list(result.scalars().all())


@router.get("/conversations/{conversation_id}/messages", response_model=List[MessageOut])
async def list_messages(conversation_id: str, db: AsyncSession = Depends(get_db)):
    conv = await db.get(TutorConversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    result = await db.execute(
        select(TutorMessage)
        .where(TutorMessage.conversation_id == conversation_id)
        .order_by(TutorMessage.created_at.asc())
    )
    return list(result.scalars().all())


@router.post("/conversations/{conversation_id}/messages")
async def send_message(
    conversation_id: str, body: MessageCreate, db: AsyncSession = Depends(get_db)
):
    conv = await db.get(TutorConversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")

    # Persist the user's message.
    user_msg = TutorMessage(
        conversation_id=conversation_id, role="user", content=body.content
    )
    db.add(user_msg)
    await db.commit()

    # Load history (prior to this turn) and the knowledge base up front.
    hist_result = await db.execute(
        select(TutorMessage)
        .where(TutorMessage.conversation_id == conversation_id)
        .where(TutorMessage.id != user_msg.id)
        .order_by(TutorMessage.created_at.asc())
    )
    history = [{"role": m.role, "content": m.content} for m in hist_result.scalars().all()]

    chunk_rows = (await db.execute(select(RagChunk))).scalars().all()
    chunks = [
        {
            "id": c.id,
            "source_id": c.source_id,
            "title": c.title,
            "content": c.content,
            "embedding": c.embedding,
        }
        for c in chunk_rows
    ]

    provider_name = get_llm_provider().name

    # Pierna vectorial: usa pgvector real si está activo y disponible; si no,
    # el retriever cae al coseno en memoria sobre los chunks cargados.
    retriever: HybridRetriever
    if settings.VECTOR_BACKEND == "pgvector" and pgvector_store.READY:
        async def _pg_search(query_vec, k):
            return await pgvector_store.search(db, query_vec, k)

        retriever = HybridRetriever(rrf_k=settings.RRF_K, vector_searcher=_pg_search)
    else:
        retriever = HybridRetriever(rrf_k=settings.RRF_K)

    async def event_stream():
        final: dict = {}
        async for ev in run_tutor_graph(
            body.content, history, body.p_mastery_context, chunks, retriever=retriever
        ):
            if ev.get("type") == "final":
                final = ev
                continue
            yield _sse(ev)

        # Persist the assistant message (dependency session stays open through
        # the streaming response lifecycle).
        assistant = TutorMessage(
            conversation_id=conversation_id,
            role="assistant",
            content=final.get("content", ""),
            citations=final.get("citations", []),
            follow_ups=final.get("follow_ups", []),
            nli_verified=bool(final.get("nli_verified", False)),
            nli_score=str(final.get("nli_score", 0.0)),
            is_medical=bool(final.get("is_medical", True)),
            provider=provider_name,
        )
        db.add(assistant)
        await db.commit()
        await db.refresh(assistant)

        yield _sse(
            {
                "type": "done",
                "message_id": assistant.id,
                "nli_verified": assistant.nli_verified,
                "citations": final.get("citations", []),
                "follow_ups": final.get("follow_ups", []),
            }
        )

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.post("/rag/documents", response_model=DocumentIngestOut, status_code=201)
async def ingest_rag_document(body: DocumentIngest, db: AsyncSession = Depends(get_db)):
    """Ingesta un documento clínico (fuente + pasajes) al índice RAG.

    Calcula embeddings y los indexa en la columna JSON y, si pgvector está
    activo, también en la tabla vectorial `rag_embeddings`.
    """
    chunk_ids = await ingest_document(
        db,
        title=body.title,
        source_type=body.source_type,
        chunks=[(c.title, c.content) for c in body.chunks],
    )
    return DocumentIngestOut(
        chunk_ids=chunk_ids,
        chunks_ingested=len(chunk_ids),
        vector_backend="pgvector" if (settings.VECTOR_BACKEND == "pgvector" and pgvector_store.READY) else "memory",
    )


@router.post("/messages/{message_id}/feedback", response_model=FeedbackOut, status_code=201)
async def submit_feedback(
    message_id: str, body: FeedbackCreate, db: AsyncSession = Depends(get_db)
):
    msg = await db.get(TutorMessage, message_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Mensaje no encontrado")
    fb = TutorFeedback(message_id=message_id, rating=body.rating, comment=body.comment)
    db.add(fb)
    await db.commit()
    await db.refresh(fb)
    return fb


@router.get("/health")
async def health():
    return {"status": "ok", "service": "tutor-svc"}
