from __future__ import annotations

import asyncio
import json
from typing import List, Set

import structlog
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

logger = structlog.get_logger(__name__)

router = APIRouter(tags=["WebSocket"])

# Redis client set by main.py after startup
_redis_client = None


def set_redis_client(client) -> None:
    global _redis_client
    _redis_client = client


class ConnectionManager:
    """Manages active WebSocket connections."""

    def __init__(self) -> None:
        self._connections: Set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections.add(websocket)
        logger.info("websocket_connected", total=len(self._connections))

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)
        logger.info("websocket_disconnected", total=len(self._connections))

    async def broadcast(self, message: str) -> None:
        """Broadcast a raw JSON string to all connected clients."""
        dead: List[WebSocket] = []
        async with self._lock:
            connections = set(self._connections)

        for ws in connections:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)

        if dead:
            async with self._lock:
                for ws in dead:
                    self._connections.discard(ws)

    @property
    def active_count(self) -> int:
        return len(self._connections)


manager = ConnectionManager()


@router.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """
    Real-time WebSocket for live dashboard updates.

    Publishes to connected clients:
    - New insights       (type: "insight")
    - Health updates     (type: "health_update")
    - Critical alerts    (type: "alert")
    - New ERROR events   (type: "log_event")

    Uses Redis pub/sub as the broadcast mechanism for multi-instance support.
    Falls back to a keep-alive ping loop if Redis is unavailable.
    """
    await manager.connect(websocket)
    try:
        if _redis_client is not None:
            await _subscribe_redis(websocket)
        else:
            await _keepalive_loop(websocket)
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as exc:
        logger.error("websocket_error", error=str(exc))
        manager.disconnect(websocket)


async def _subscribe_redis(websocket: WebSocket) -> None:
    """Subscribe to Redis pub/sub and forward messages to the client."""
    pubsub = _redis_client.pubsub()  # type: ignore[union-attr]
    await pubsub.subscribe("log-insights-live")
    try:
        async for message in pubsub.listen():
            if message.get("type") == "message":
                data = message.get("data", "")
                if isinstance(data, bytes):
                    data = data.decode("utf-8")
                await websocket.send_text(data)
    except WebSocketDisconnect:
        raise
    finally:
        await pubsub.unsubscribe("log-insights-live")
        await pubsub.aclose()


async def _keepalive_loop(websocket: WebSocket) -> None:
    """Send periodic ping frames when Redis is not available."""
    while True:
        await asyncio.sleep(30)
        await websocket.send_text(json.dumps({"type": "ping", "payload": {}}))


async def publish_to_websockets(message_type: str, payload: dict) -> None:
    """
    Publish a message to all WebSocket clients via Redis pub/sub.

    This function is called from other parts of the application (e.g., the
    Kafka consumer or scheduler) to push real-time updates.
    """
    msg = json.dumps({"type": message_type, "payload": payload})
    if _redis_client is not None:
        try:
            await _redis_client.publish("log-insights-live", msg)  # type: ignore[union-attr]
        except Exception as exc:
            logger.error("redis_publish_failed", error=str(exc))
            # Fall back to direct broadcast
            await manager.broadcast(msg)
    else:
        await manager.broadcast(msg)
