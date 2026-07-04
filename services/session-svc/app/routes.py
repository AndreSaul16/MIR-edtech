from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException, Depends, status
from typing import List, Dict, Set
from datetime import datetime
from uuid import uuid4, UUID
import json

from app.database import get_database, db_instance
from app.redis_pubsub import redis_pubsub
from app.outbox import enqueue_event

router = APIRouter()


@router.get("/health")
async def health():
    return {"status": "ok", "service": "session-svc"}

# Gestor local de conexiones WebSocket activas en esta instancia
class ConnectionManager:
    def __init__(self):
        # Mapea session_id -> conjunto de WebSockets conectados localmente
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, session_id: str):
        await websocket.accept()
        if session_id not in self.active_connections:
            self.active_connections[session_id] = set()
            # Suscribirse al canal de Redis de esta sesión para recibir mensajes de otras réplicas
            await redis_pubsub.subscribe(f"session_{session_id}", self.broadcast_local)
        self.active_connections[session_id].add(websocket)

    async def disconnect(self, websocket: WebSocket, session_id: str):
        if session_id in self.active_connections:
            self.active_connections[session_id].discard(websocket)
            if not self.active_connections[session_id]:
                del self.active_connections[session_id]
                # Desuscribirse de Redis al no haber clientes locales
                await redis_pubsub.unsubscribe(f"session_{session_id}", self.broadcast_local)

    async def broadcast_local(self, message: dict):
        """Difunde el mensaje a todos los WebSockets locales de esta sesión."""
        session_id = message.get("session_id")
        if session_id in self.active_connections:
            # Serializar mensaje a JSON
            payload = json.dumps(message)
            for connection in list(self.active_connections[session_id]):
                try:
                    await connection.send_text(payload)
                except Exception:
                    # Conexión rota, se limpiará en el disconnect
                    pass

    async def broadcast_global(self, session_id: str, message: dict):
        """Publica el mensaje en Redis para que todas las réplicas lo difundan."""
        message["session_id"] = session_id
        await redis_pubsub.publish(f"session_{session_id}", message)

manager = ConnectionManager()


async def _persist_answer_with_outbox(db, session_id: str, user_id: str, is_correct: bool, payload: dict):
    """
    Escribe el cambio de puntuación y el evento de outbox de forma atómica (ADR-012).
    Usa una transacción de MongoDB (replica set rs0) cuando está disponible; si no,
    degrada a escrituras secuenciales sin romper el flujo.
    """
    async def _writes(session=None):
        if is_correct:
            await db.rooms.update_one(
                {"_id": session_id},
                {"$inc": {f"scores.{user_id}": payload["points"]}},
                session=session,
            )
        await enqueue_event(db, "session.answer_recorded", session_id, payload, session=session)

    client = getattr(db_instance, "client", None)
    if client is not None:
        try:
            async with await client.start_session() as mongo_session:
                async with mongo_session.start_transaction():
                    await _writes(session=mongo_session)
            return
        except Exception:
            # Sin replica set / transacciones no disponibles → fallback secuencial.
            pass
    await _writes(session=None)


@router.post("/rooms", status_code=status.HTTP_201_CREATED)
async def create_room(title: str, creator_id: str, db = Depends(get_database)):
    room_id = str(uuid4())
    room = {
        "_id": room_id,
        "title": title,
        "creator_id": creator_id,
        "status": "waiting", # waiting | active | completed
        "created_at": datetime.utcnow(),
        "members": [creator_id],
        "current_question_index": 0,
        "scores": {creator_id: 0}
    }
    await db.rooms.insert_one(room)
    return room

@router.get("/rooms", response_model=List[dict])
async def list_rooms(db = Depends(get_database)):
    rooms = await db.rooms.find({"status": "waiting"}).to_list(length=100)
    return rooms

@router.websocket("/ws/session/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str, user_id: str):
    await manager.connect(websocket, session_id)
    db = get_database()
    
    # Notificar unión del usuario
    join_event = {
        "type": "user_joined",
        "user_id": user_id,
        "timestamp": datetime.utcnow().isoformat()
    }
    await manager.broadcast_global(session_id, join_event)
    
    # Agregar usuario a la sala en MongoDB
    await db.rooms.update_one(
        {"_id": session_id},
        {"$addToSet": {"members": user_id}, "$set": {f"scores.{user_id}": 0}}
    )

    try:
        while True:
            # Escuchar mensajes del cliente
            data = await websocket.receive_text()
            message = json.loads(data)
            
            # Procesar eventos (ej. respuesta enviada)
            if message.get("type") == "submit_answer":
                is_correct = message.get("is_correct", False)
                # Actualizar puntuación + evento de outbox de forma atómica (ADR-012).
                # El outbox propaga el progreso a gamification/dkt vía relay Redis idempotente.
                progress_payload = {
                    "user_id": user_id,
                    "session_id": session_id,
                    "is_correct": is_correct,
                    "skill_id": message.get("skill_id"),
                    "item_id": message.get("item_id"),
                    "points": 10 if is_correct else 0,
                }
                await _persist_answer_with_outbox(db, session_id, user_id, is_correct, progress_payload)

                # Difundir respuesta
                answer_event = {
                    "type": "user_answered",
                    "user_id": user_id,
                    "is_correct": is_correct,
                    "timestamp": datetime.utcnow().isoformat()
                }
                await manager.broadcast_global(session_id, answer_event)
                
    except WebSocketDisconnect:
        await manager.disconnect(websocket, session_id)
        
        # Quitar usuario de la sala o actualizar estado
        await db.rooms.update_one(
            {"_id": session_id},
            {"$pull": {"members": user_id}}
        )
        
        leave_event = {
            "type": "user_left",
            "user_id": user_id,
            "timestamp": datetime.utcnow().isoformat()
        }
        await manager.broadcast_global(session_id, leave_event)
