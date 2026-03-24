from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional

import structlog
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ServiceHealthScore

logger = structlog.get_logger(__name__)


class HealthRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def upsert_health_score(
        self, service: str, score_data: dict
    ) -> ServiceHealthScore:
        now = datetime.now(tz=timezone.utc)
        stmt = (
            pg_insert(ServiceHealthScore)
            .values(
                id=uuid.uuid4(),
                service=service,
                health_score=score_data["health_score"],
                error_rate=score_data["error_rate"],
                warn_rate=score_data.get("warn_rate", 0.0),
                total_events=score_data.get("total_events", 0),
                error_count=score_data.get("error_count", 0),
                status=score_data["status"],
                last_analysis_at=now,
                updated_at=now,
            )
            .on_conflict_do_update(
                index_elements=["service"],
                set_={
                    "health_score": score_data["health_score"],
                    "error_rate": score_data["error_rate"],
                    "warn_rate": score_data.get("warn_rate", 0.0),
                    "total_events": score_data.get("total_events", 0),
                    "error_count": score_data.get("error_count", 0),
                    "status": score_data["status"],
                    "last_analysis_at": now,
                    "updated_at": now,
                },
            )
            .returning(ServiceHealthScore)
        )
        result = await self.session.execute(stmt)
        row = result.fetchone()
        await self.session.flush()
        logger.info(
            "health_score_upserted",
            service=service,
            score=score_data["health_score"],
            status=score_data["status"],
        )
        # Return a fresh ORM object
        fetched = await self.get_by_service(service)
        return fetched  # type: ignore[return-value]

    async def get_all_scores(self) -> List[ServiceHealthScore]:
        result = await self.session.execute(
            select(ServiceHealthScore).order_by(ServiceHealthScore.service)
        )
        return list(result.scalars().all())

    async def get_by_service(self, service: str) -> Optional[ServiceHealthScore]:
        result = await self.session.execute(
            select(ServiceHealthScore).where(ServiceHealthScore.service == service)
        )
        return result.scalar_one_or_none()
