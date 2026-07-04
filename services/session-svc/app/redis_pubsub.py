import asyncio
import json
import redis.asyncio as aioredis
from typing import Callable, Dict, Set
from app.config import settings

class RedisPubSubManager:
    def __init__(self):
        self.redis_url = settings.REDIS_URL
        self.pubsub = None
        self.redis_client = None
        self.listeners: Dict[str, Set[Callable]] = {}
        self.listener_task = None

    async def connect(self):
        self.redis_client = aioredis.from_url(self.redis_url)
        self.pubsub = self.redis_client.pubsub()
        self.listener_task = asyncio.create_task(self._listen_to_redis())
        print("Conexión asíncrona a Redis Pub/Sub establecida.")

    async def disconnect(self):
        if self.listener_task:
            self.listener_task.cancel()
        if self.pubsub:
            await self.pubsub.close()
        if self.redis_client:
            await self.redis_client.close()
        print("Conexión a Redis Pub/Sub cerrada.")

    async def subscribe(self, channel_name: str, callback: Callable):
        if channel_name not in self.listeners:
            self.listeners[channel_name] = set()
            await self.pubsub.subscribe(channel_name)
        self.listeners[channel_name].add(callback)

    async def unsubscribe(self, channel_name: str, callback: Callable):
        if channel_name in self.listeners:
            self.listeners[channel_name].discard(callback)
            if not self.listeners[channel_name]:
                del self.listeners[channel_name]
                await self.pubsub.unsubscribe(channel_name)

    async def publish(self, channel_name: str, message: dict):
        if self.redis_client:
            await self.redis_client.publish(channel_name, json.dumps(message))

    async def _listen_to_redis(self):
        try:
            while True:
                if self.pubsub:
                    message = await self.pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                    if message:
                        channel = message["channel"].decode("utf-8")
                        data = json.loads(message["data"].decode("utf-8"))
                        if channel in self.listeners:
                            for callback in self.listeners[channel]:
                                try:
                                    await callback(data)
                                except Exception as e:
                                    print(f"Error en callback de Redis Pub/Sub: {e}")
                await asyncio.sleep(0.01)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            print(f"Error en bucle de escucha de Redis Pub/Sub: {e}")

redis_pubsub = RedisPubSubManager()
