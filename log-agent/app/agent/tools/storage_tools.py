from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional

import structlog

from app.db.database import get_session
from app.db.models import AnalysisSummary
from app.db.repositories.health_repo import HealthRepository
from app.db.repositories.insight_repo import InsightRepository

logger = structlog.get_logger(__name__)


async def save_insight(
    severity: str,
    category: str,
    title: str,
    summary: str,
    window_start: str,
    window_end: str,
    service: Optional[str] = None,
    root_cause: Optional[str] = None,
    suggestion: Optional[str] = None,
    trace_ids: Optional[List[str]] = None,
    event_count: int = 0,
) -> dict:
    """Save an AI-generated insight to the database.

    Args:
        severity: CRITICAL | HIGH | MEDIUM | LOW
        category: SAGA_FAILURE | ERROR_SPIKE | ANOMALY | PERFORMANCE | SECURITY | INFO
        title: Short descriptive title.
        summary: AI-generated narrative (2-4 sentences).
        window_start: ISO-8601 datetime string for analysis window start.
        window_end: ISO-8601 datetime string for analysis window end.
        service: Originating service. None for cross-service insights.
        root_cause: Root cause explanation.
        suggestion: Actionable remediation suggestion.
        trace_ids: List of related traceId strings.
        event_count: Number of raw log events analyzed.

    Returns:
        Dict with the saved insight's id and metadata.
    """
    try:
        start_dt = datetime.fromisoformat(window_start.replace("Z", "+00:00"))
        end_dt = datetime.fromisoformat(window_end.replace("Z", "+00:00"))
    except (ValueError, AttributeError) as exc:
        logger.warning("save_insight_bad_datetime", error=str(exc))
        now = datetime.now(tz=timezone.utc)
        start_dt = now
        end_dt = now

    insight_data = {
        "service": service,
        "severity": severity,
        "category": category,
        "title": title,
        "summary": summary,
        "root_cause": root_cause,
        "suggestion": suggestion,
        "affected_trace_ids": trace_ids or [],
        "raw_event_count": event_count,
        "time_window_start": start_dt,
        "time_window_end": end_dt,
    }

    try:
        async with get_session() as session:
            repo = InsightRepository(session)
            insight = await repo.create(insight_data)
            return {
                "id": str(insight.id),
                "service": insight.service,
                "severity": insight.severity,
                "category": insight.category,
                "title": insight.title,
                "created_at": insight.created_at.isoformat() if insight.created_at else None,
            }
    except Exception as exc:
        logger.error("save_insight_failed", error=str(exc))
        return {"error": str(exc)}


async def update_service_health(
    service: str,
    health_score: int,
    error_rate: float,
    warn_rate: float,
    total: int,
    errors: int,
    status: str,
) -> dict:
    """Update the health score for a service in the database.

    Args:
        service: Service name.
        health_score: 0-100 score.
        error_rate: Fraction of log events that are errors.
        warn_rate: Fraction of log events that are warnings.
        total: Total log event count.
        errors: Error event count.
        status: HEALTHY | DEGRADED | CRITICAL.

    Returns:
        Dict representing the upserted ServiceHealthScore.
    """
    score_data = {
        "health_score": health_score,
        "error_rate": error_rate,
        "warn_rate": warn_rate,
        "total_events": total,
        "error_count": errors,
        "status": status,
    }

    try:
        async with get_session() as session:
            repo = HealthRepository(session)
            score = await repo.upsert_health_score(service=service, score_data=score_data)
            return {
                "service": score.service,
                "health_score": score.health_score,
                "status": score.status,
                "updated_at": score.updated_at.isoformat() if score.updated_at else None,
            }
    except Exception as exc:
        logger.error("update_service_health_failed", service=service, error=str(exc))
        return {"error": str(exc)}


async def save_analysis_summary(
    window_minutes: int,
    summary_text: str,
    key_findings: List[str],
    services: List[str],
    total_events: int,
    critical: int,
    high: int,
) -> dict:
    """Save a periodic analysis summary to the database.

    Args:
        window_minutes: Analysis window (5, 15, or 60).
        summary_text: Full AI-generated narrative summary.
        key_findings: List of bullet-point finding strings.
        services: List of service names analyzed.
        total_events: Total log events in the window.
        critical: Count of CRITICAL severity insights.
        high: Count of HIGH severity insights.

    Returns:
        Dict with the saved summary's id and created_at.
    """
    try:
        async with get_session() as session:
            summary = AnalysisSummary(
                id=uuid.uuid4(),
                window_minutes=window_minutes,
                summary_text=summary_text,
                key_findings=key_findings,
                services_analyzed=services,
                total_events_analyzed=total_events,
                critical_count=critical,
                high_count=high,
            )
            session.add(summary)
            await session.flush()
            await session.refresh(summary)
            logger.info(
                "analysis_summary_saved",
                id=str(summary.id),
                window_minutes=window_minutes,
                critical=critical,
                high=high,
            )
            return {
                "id": str(summary.id),
                "window_minutes": window_minutes,
                "created_at": summary.created_at.isoformat() if summary.created_at else None,
            }
    except Exception as exc:
        logger.error("save_analysis_summary_failed", error=str(exc))
        return {"error": str(exc)}
