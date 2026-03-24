from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import structlog
from sqlalchemy import and_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Insight

logger = structlog.get_logger(__name__)


class InsightRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create(self, insight_data: dict) -> Insight:
        insight = Insight(
            id=uuid.uuid4(),
            service=insight_data.get("service"),
            severity=insight_data["severity"],
            category=insight_data["category"],
            title=insight_data["title"],
            summary=insight_data["summary"],
            root_cause=insight_data.get("root_cause"),
            suggestion=insight_data.get("suggestion"),
            affected_trace_ids=insight_data.get("affected_trace_ids", []),
            raw_event_count=insight_data.get("raw_event_count", 0),
            time_window_start=insight_data["time_window_start"],
            time_window_end=insight_data["time_window_end"],
            is_active=True,
        )
        self.session.add(insight)
        await self.session.flush()
        await self.session.refresh(insight)
        logger.info(
            "insight_created",
            insight_id=str(insight.id),
            severity=insight.severity,
            category=insight.category,
        )
        return insight

    async def get_by_id(self, insight_id: uuid.UUID) -> Optional[Insight]:
        result = await self.session.execute(
            select(Insight).where(Insight.id == insight_id)
        )
        return result.scalar_one_or_none()

    async def list_insights(
        self,
        service: Optional[str] = None,
        severity: Optional[str] = None,
        category: Optional[str] = None,
        is_active: Optional[bool] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[Insight]:
        stmt = select(Insight).order_by(Insight.created_at.desc())
        filters = []
        if service is not None:
            filters.append(Insight.service == service)
        if severity is not None:
            filters.append(Insight.severity == severity)
        if category is not None:
            filters.append(Insight.category == category)
        if is_active is not None:
            filters.append(Insight.is_active == is_active)
        if filters:
            stmt = stmt.where(and_(*filters))
        stmt = stmt.limit(limit).offset(offset)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_active_insights(self) -> List[Insight]:
        result = await self.session.execute(
            select(Insight)
            .where(Insight.is_active == True)  # noqa: E712
            .order_by(Insight.created_at.desc())
        )
        return list(result.scalars().all())

    async def resolve_insight(self, insight_id: uuid.UUID) -> Optional[Insight]:
        now = datetime.now(tz=timezone.utc)
        await self.session.execute(
            update(Insight)
            .where(Insight.id == insight_id)
            .values(is_active=False, resolved_at=now)
        )
        await self.session.flush()
        return await self.get_by_id(insight_id)

    async def get_recent(
        self, minutes: int = 60, service: Optional[str] = None
    ) -> List[Insight]:
        cutoff = datetime.now(tz=timezone.utc) - timedelta(minutes=minutes)
        stmt = (
            select(Insight)
            .where(Insight.created_at >= cutoff)
            .order_by(Insight.created_at.desc())
        )
        if service is not None:
            stmt = stmt.where(Insight.service == service)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def count(self) -> int:
        from sqlalchemy import func as sqlfunc
        result = await self.session.execute(
            select(sqlfunc.count(Insight.id))
        )
        return result.scalar_one()
