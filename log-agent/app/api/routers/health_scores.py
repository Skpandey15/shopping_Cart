from __future__ import annotations

from typing import List, Optional

import structlog
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.repositories.health_repo import HealthRepository
from app.schemas.models import ServiceHealthScoreRead

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/health-scores", tags=["Health Scores"])


@router.get("", response_model=List[ServiceHealthScoreRead])
async def list_health_scores(
    db: AsyncSession = Depends(get_db),
) -> List[ServiceHealthScoreRead]:
    repo = HealthRepository(db)
    scores = await repo.get_all_scores()
    return [ServiceHealthScoreRead.model_validate(s) for s in scores]


@router.get("/{service}", response_model=ServiceHealthScoreRead)
async def get_service_health(
    service: str,
    db: AsyncSession = Depends(get_db),
) -> ServiceHealthScoreRead:
    repo = HealthRepository(db)
    score = await repo.get_by_service(service)
    if score is None:
        raise HTTPException(
            status_code=404,
            detail=f"Health score for service '{service}' not found",
        )
    return ServiceHealthScoreRead.model_validate(score)
