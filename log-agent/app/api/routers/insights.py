from __future__ import annotations

import uuid
from typing import List, Optional

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import AnalysisSummary
from app.db.repositories.insight_repo import InsightRepository
from app.schemas.models import AnalysisSummaryRead, InsightRead, PaginatedResponse
from sqlalchemy import select

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/insights", tags=["Insights"])


@router.get("", response_model=PaginatedResponse[InsightRead])
async def list_insights(
    service: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    is_active: Optional[bool] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[InsightRead]:
    repo = InsightRepository(db)
    items = await repo.list_insights(
        service=service,
        severity=severity,
        category=category,
        is_active=is_active,
        limit=limit,
        offset=offset,
    )
    total = await repo.count()
    return PaginatedResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=[InsightRead.model_validate(i) for i in items],
    )


@router.get("/active", response_model=List[InsightRead])
async def list_active_insights(
    db: AsyncSession = Depends(get_db),
) -> List[InsightRead]:
    repo = InsightRepository(db)
    items = await repo.get_active_insights()
    return [InsightRead.model_validate(i) for i in items]


@router.get("/summary", response_model=Optional[AnalysisSummaryRead])
async def get_latest_summary(
    db: AsyncSession = Depends(get_db),
) -> Optional[AnalysisSummaryRead]:
    result = await db.execute(
        select(AnalysisSummary).order_by(AnalysisSummary.created_at.desc()).limit(1)
    )
    summary = result.scalar_one_or_none()
    if summary is None:
        return None
    return AnalysisSummaryRead.model_validate(summary)


@router.get("/{insight_id}", response_model=InsightRead)
async def get_insight(
    insight_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> InsightRead:
    repo = InsightRepository(db)
    insight = await repo.get_by_id(insight_id)
    if insight is None:
        raise HTTPException(status_code=404, detail="Insight not found")
    return InsightRead.model_validate(insight)


@router.post("/{insight_id}/resolve", response_model=InsightRead)
async def resolve_insight(
    insight_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> InsightRead:
    repo = InsightRepository(db)
    insight = await repo.resolve_insight(insight_id)
    if insight is None:
        raise HTTPException(status_code=404, detail="Insight not found")
    return InsightRead.model_validate(insight)
