from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

import structlog
from sqlalchemy import and_, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import LogEvent

logger = structlog.get_logger(__name__)


class EventRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def bulk_insert(self, events: List[dict]) -> int:
        """Bulk insert log events. Returns the number of inserted rows."""
        if not events:
            return 0
        objs = [
            LogEvent(
                id=uuid.uuid4(),
                service=e["service"],
                level=e["level"],
                message=e["message"],
                trace_id=e.get("trace_id"),
                span_id=e.get("span_id"),
                logger_name=e.get("logger_name"),
                thread_name=e.get("thread_name"),
                exception_class=e.get("exception_class"),
                stack_trace=e.get("stack_trace"),
                extra_fields=e.get("extra_fields"),
                ai_label=e.get("ai_label"),
                ai_processed=e.get("ai_processed", False),
            )
            for e in events
        ]
        self.session.add_all(objs)
        await self.session.flush()
        logger.info("log_events_bulk_inserted", count=len(objs))
        return len(objs)

    async def get_recent_events(
        self,
        service: Optional[str] = None,
        level: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> List[LogEvent]:
        stmt = select(LogEvent).order_by(LogEvent.created_at.desc())
        filters = []
        if service is not None:
            filters.append(LogEvent.service == service)
        if level is not None:
            filters.append(LogEvent.level == level)
        if filters:
            stmt = stmt.where(and_(*filters))
        stmt = stmt.limit(limit).offset(offset)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_by_trace_id(self, trace_id: str) -> List[LogEvent]:
        result = await self.session.execute(
            select(LogEvent)
            .where(LogEvent.trace_id == trace_id)
            .order_by(LogEvent.created_at.asc())
        )
        return list(result.scalars().all())

    async def count_by_level(
        self, service: Optional[str], minutes: int
    ) -> Dict[str, int]:
        cutoff = datetime.now(tz=timezone.utc) - timedelta(minutes=minutes)
        stmt = (
            select(LogEvent.level, func.count(LogEvent.id).label("cnt"))
            .where(LogEvent.created_at >= cutoff)
            .group_by(LogEvent.level)
        )
        if service is not None:
            stmt = stmt.where(LogEvent.service == service)
        result = await self.session.execute(stmt)
        return {row.level: row.cnt for row in result.all()}

    async def get_unprocessed_batch(self, limit: int = 100) -> List[LogEvent]:
        result = await self.session.execute(
            select(LogEvent)
            .where(LogEvent.ai_processed == False)  # noqa: E712
            .order_by(LogEvent.created_at.asc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def mark_processed(self, ids: List[uuid.UUID]) -> None:
        if not ids:
            return
        await self.session.execute(
            update(LogEvent)
            .where(LogEvent.id.in_(ids))
            .values(ai_processed=True)
        )
        await self.session.flush()

    async def count_by_service_and_level(
        self, minutes: int
    ) -> List[Dict[str, object]]:
        """Return event counts grouped by (service, level) for the last N minutes."""
        cutoff = datetime.now(tz=timezone.utc) - timedelta(minutes=minutes)
        stmt = (
            select(
                LogEvent.service,
                LogEvent.level,
                func.count(LogEvent.id).label("cnt"),
            )
            .where(LogEvent.created_at >= cutoff)
            .group_by(LogEvent.service, LogEvent.level)
            .order_by(LogEvent.service, LogEvent.level)
        )
        result = await self.session.execute(stmt)
        return [
            {"service": row.service, "level": row.level, "count": row.cnt}
            for row in result.all()
        ]

    async def get_top_errors(
        self,
        service: Optional[str],
        minutes: int,
        top_n: int = 10,
    ) -> List[Dict[str, object]]:
        cutoff = datetime.now(tz=timezone.utc) - timedelta(minutes=minutes)
        stmt = (
            select(
                LogEvent.service,
                LogEvent.message,
                func.count(LogEvent.id).label("cnt"),
                func.max(LogEvent.created_at).label("last_occurrence"),
            )
            .where(
                and_(
                    LogEvent.created_at >= cutoff,
                    LogEvent.level.in_(["ERROR", "CRITICAL"]),
                )
            )
            .group_by(LogEvent.service, LogEvent.message)
            .order_by(func.count(LogEvent.id).desc())
            .limit(top_n)
        )
        if service is not None:
            stmt = stmt.where(LogEvent.service == service)
        result = await self.session.execute(stmt)
        return [
            {
                "message": row.message,
                "service": row.service,
                "count": row.cnt,
                "last_occurrence": (
                    row.last_occurrence.isoformat() if row.last_occurrence else None
                ),
            }
            for row in result.all()
        ]

    async def error_rate_time_series(
        self, service: Optional[str], minutes: int, bucket_minutes: int = 5
    ) -> List[Dict[str, object]]:
        """Return error rates per (time-bucket, service) for charting.

        Returns list of {time, service, error_rate, total, errors} dicts
        matching the ErrorRateDataPoint TypeScript type in the dashboard.

        Strategy: query per-minute counts from Postgres, then bucket in Python.
        """
        cutoff = datetime.now(tz=timezone.utc) - timedelta(minutes=minutes)

        stmt = (
            select(
                func.date_trunc("minute", LogEvent.created_at).label("minute"),
                LogEvent.service,
                LogEvent.level,
                func.count(LogEvent.id).label("cnt"),
            )
            .where(LogEvent.created_at >= cutoff)
            .group_by("minute", LogEvent.service, LogEvent.level)
            .order_by("minute", LogEvent.service)
        )
        if service is not None:
            stmt = stmt.where(LogEvent.service == service)

        result = await self.session.execute(stmt)
        rows = result.all()

        # Pivot per-minute rows into bucket_minutes-sized (bucket_ts, service) buckets
        pivot: Dict[tuple, Dict[str, object]] = {}
        for row in rows:
            if row.minute is None:
                continue
            # Round down to the nearest bucket_minutes boundary
            minute_val = row.minute.minute
            rounded_minute = (minute_val // bucket_minutes) * bucket_minutes
            bucket_ts = row.minute.replace(minute=rounded_minute, second=0, microsecond=0)
            bucket_iso = bucket_ts.isoformat()
            key = (bucket_iso, row.service)
            if key not in pivot:
                pivot[key] = {
                    "time": bucket_iso,
                    "service": row.service,
                    "total": 0,
                    "errors": 0,
                }
            pivot[key]["total"] = int(pivot[key]["total"]) + row.cnt  # type: ignore[operator]
            if row.level in ("ERROR", "CRITICAL"):
                pivot[key]["errors"] = int(pivot[key]["errors"]) + row.cnt  # type: ignore[operator]

        return [
            {
                "time": v["time"],
                "service": v["service"],
                "total": v["total"],
                "errors": v["errors"],
                "error_rate": (
                    int(v["errors"]) / int(v["total"]) if int(v["total"]) > 0 else 0.0
                ),
            }
            for v in sorted(pivot.values(), key=lambda x: (x["time"] or "", x["service"]))
        ]
