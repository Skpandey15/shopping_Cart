from __future__ import annotations

from typing import Any, Dict, List, Optional

import structlog
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import AnalysisSummary
from app.db.repositories.event_repo import EventRepository
from app.schemas.models import AnalysisSummaryRead

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/error-rates", response_model=List[Dict[str, Any]])
async def get_error_rates(
    service: Optional[str] = Query(default=None),
    minutes: int = Query(default=60, ge=5, le=1440),
    bucket_minutes: int = Query(default=5, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Error rates per service bucketed by time for charting."""
    repo = EventRepository(db)
    return await repo.error_rate_time_series(
        service=service, minutes=minutes, bucket_minutes=bucket_minutes
    )


@router.get("/top-errors", response_model=List[Dict[str, Any]])
async def get_top_errors(
    service: Optional[str] = Query(default=None),
    minutes: int = Query(default=60, ge=5, le=1440),
    top_n: int = Query(default=10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Most frequent error messages in the given window."""
    repo = EventRepository(db)
    return await repo.get_top_errors(
        service=service, minutes=minutes, top_n=top_n
    )


@router.get("/summaries", response_model=List[AnalysisSummaryRead])
async def list_summaries(
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> List[AnalysisSummaryRead]:
    """List recent AI analysis summaries."""
    result = await db.execute(
        select(AnalysisSummary)
        .order_by(AnalysisSummary.created_at.desc())
        .limit(limit)
    )
    summaries = result.scalars().all()
    return [AnalysisSummaryRead.model_validate(s) for s in summaries]


@router.get("/heatmap", response_model=List[Dict[str, Any]])
async def get_heatmap(
    minutes: int = Query(default=60, ge=5, le=1440),
    db: AsyncSession = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Error counts by service x time bucket for heatmap visualisation.

    Returns list of {service, bucket, error_count, warn_count, total_count}.
    """
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import and_, func

    from app.db.models import LogEvent

    cutoff = datetime.now(tz=timezone.utc) - timedelta(minutes=minutes)

    stmt = (
        select(
            LogEvent.service,
            func.date_trunc("minute", LogEvent.created_at).label("bucket"),
            LogEvent.level,
            func.count(LogEvent.id).label("cnt"),
        )
        .where(LogEvent.created_at >= cutoff)
        .group_by(LogEvent.service, "bucket", LogEvent.level)
        .order_by(LogEvent.service, "bucket")
    )
    result = await db.execute(stmt)
    rows = result.all()

    # Pivot into {service, bucket} -> {error_count, warn_count, total_count}
    pivot: Dict[tuple, Dict[str, Any]] = {}
    for row in rows:
        key = (row.service, row.bucket.isoformat() if row.bucket else "")
        if key not in pivot:
            pivot[key] = {
                "service": row.service,
                "bucket": row.bucket.isoformat() if row.bucket else None,
                "error_count": 0,
                "warn_count": 0,
                "total_count": 0,
            }
        pivot[key]["total_count"] += row.cnt
        if row.level in ("ERROR", "CRITICAL"):
            pivot[key]["error_count"] += row.cnt
        elif row.level in ("WARN", "WARNING"):
            pivot[key]["warn_count"] += row.cnt

    return list(pivot.values())
