from __future__ import annotations

from typing import Any, Dict, List, Optional

import structlog
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.repositories.event_repo import EventRepository
from app.schemas.models import LogEventRead, PaginatedResponse

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/log-events", tags=["Log Events"])


@router.get("", response_model=PaginatedResponse[LogEventRead])
async def list_log_events(
    service: Optional[str] = Query(default=None),
    level: Optional[str] = Query(default=None),
    trace_id: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[LogEventRead]:
    repo = EventRepository(db)
    if trace_id:
        # trace_id search overrides other filters
        items = await repo.get_by_trace_id(trace_id)
        total = len(items)
        page = items[offset : offset + limit]
        return PaginatedResponse(
            total=total,
            limit=limit,
            offset=offset,
            items=[LogEventRead.model_validate(e) for e in page],
        )

    items = await repo.get_recent_events(
        service=service, level=level, limit=limit, offset=offset
    )
    return PaginatedResponse(
        total=len(items),
        limit=limit,
        offset=offset,
        items=[LogEventRead.model_validate(e) for e in items],
    )


@router.get("/trace/{trace_id}", response_model=List[LogEventRead])
async def get_events_by_trace(
    trace_id: str,
    db: AsyncSession = Depends(get_db),
) -> List[LogEventRead]:
    """Return all log events for a traceId across all services (saga view)."""
    repo = EventRepository(db)
    events = await repo.get_by_trace_id(trace_id)
    return [LogEventRead.model_validate(e) for e in events]


@router.get("/stats", response_model=List[Dict[str, Any]])
async def get_event_stats(
    minutes: int = Query(default=60, ge=1, le=1440),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Event counts grouped by service and level for the last N minutes."""
    repo = EventRepository(db)
    return await repo.count_by_service_and_level(minutes=minutes)
