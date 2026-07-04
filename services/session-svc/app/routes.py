from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException, Depends, status
from typing import List, Dict, Set
from datetime import datetime
from uuid import uuid4, UUID
import json

from app.database import get_database
from app.redis_pubsub import redis_pubsub

router = APIRouter()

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
                # Actualizar puntuación en MongoDB
                if is_correct:
                    await db.rooms.update_one(
                        {"_id": session_id},
                        {"$inc": {f"scores.{user_id}": 10}}
                    )
                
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
