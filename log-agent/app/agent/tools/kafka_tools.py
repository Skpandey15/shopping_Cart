from __future__ import annotations

from typing import List, Optional

import structlog

from app.db.database import get_session
from app.db.repositories.event_repo import EventRepository

logger = structlog.get_logger(__name__)


async def fetch_recent_logs_from_db(
    service: Optional[str] = None,
    minutes: int = 30,
    level: Optional[str] = None,
    limit: int = 200,
) -> List[dict]:
    """Fetch recent log events from the database for AI analysis.

    Args:
        service: Filter by service name. None means all services.
        minutes: How many minutes back to look (not directly applied here; caller
                 can combine with get_recent_events which filters by offset).
        level: Filter by log level (DEBUG/INFO/WARN/ERROR).
        limit: Maximum number of events to return.

    Returns:
        List of log event dicts suitable for AI consumption.
    """
    try:
        async with get_session() as session:
            repo = EventRepository(session)
            events = await repo.get_recent_events(
                service=service,
                level=level,
                limit=limit,
                offset=0,
            )
            return [
                {
                    "id": str(e.id),
                    "service": e.service,
                    "level": e.level,
                    "message": e.message,
                    "trace_id": e.trace_id,
                    "span_id": e.span_id,
                    "logger_name": e.logger_name,
                    "exception_class": e.exception_class,
                    "stack_trace": e.stack_trace,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                    "extra_fields": e.extra_fields,
                }
                for e in events
            ]
    except Exception as exc:
        logger.error("fetch_recent_logs_failed", error=str(exc))
        return []


async def fetch_logs_by_trace(trace_id: str) -> List[dict]:
    """Fetch all log events for a given traceId across all services.

    Args:
        trace_id: The distributed trace identifier.

    Returns:
        Ordered list of log event dicts (ascending by created_at).
    """
    try:
        async with get_session() as session:
            repo = EventRepository(session)
            events = await repo.get_by_trace_id(trace_id)
            return [
                {
                    "id": str(e.id),
                    "service": e.service,
                    "level": e.level,
                    "message": e.message,
                    "trace_id": e.trace_id,
                    "span_id": e.span_id,
                    "logger_name": e.logger_name,
                    "exception_class": e.exception_class,
                    "stack_trace": e.stack_trace,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                }
                for e in events
            ]
    except Exception as exc:
        logger.error("fetch_logs_by_trace_failed", trace_id=trace_id, error=str(exc))
        return []
