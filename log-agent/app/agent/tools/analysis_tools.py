from __future__ import annotations

from typing import Dict, List, Optional

import structlog

from app.config.settings import settings
from app.db.database import get_session
from app.db.repositories.event_repo import EventRepository

logger = structlog.get_logger(__name__)

KNOWN_SERVICES = [
    "auth-service",
    "api-gateway",
    "order-service",
    "inventory-service",
    "payment-service",
]


async def calculate_error_rate(
    service: Optional[str] = None,
    minutes: int = 30,
) -> dict:
    """Calculate error/warn rates from recent logs in the database.

    Args:
        service: Service name to filter by. None means all services aggregated.
        minutes: Look-back window in minutes.

    Returns:
        Dict with: service, total, errors, warnings, error_rate, warn_rate, minutes.
    """
    try:
        async with get_session() as session:
            repo = EventRepository(session)
            counts: Dict[str, int] = await repo.count_by_level(
                service=service, minutes=minutes
            )

        total = sum(counts.values())
        errors = counts.get("ERROR", 0) + counts.get("CRITICAL", 0)
        warnings = counts.get("WARN", 0) + counts.get("WARNING", 0)
        error_rate = errors / total if total else 0.0
        warn_rate = warnings / total if total else 0.0

        return {
            "service": service or "all",
            "total": total,
            "errors": errors,
            "warnings": warnings,
            "error_rate": round(error_rate, 4),
            "warn_rate": round(warn_rate, 4),
            "minutes": minutes,
            "level_breakdown": counts,
        }
    except Exception as exc:
        logger.error("calculate_error_rate_failed", service=service, error=str(exc))
        return {
            "service": service or "all",
            "total": 0,
            "errors": 0,
            "warnings": 0,
            "error_rate": 0.0,
            "warn_rate": 0.0,
            "minutes": minutes,
            "level_breakdown": {},
        }


async def detect_error_spike(
    service: str,
    minutes: int = 15,
    threshold: Optional[float] = None,
) -> dict:
    """Detect if error rate in the current window exceeds the baseline.

    Compares the current window against the previous equivalent window.

    Args:
        service: Service name.
        minutes: Window size in minutes.
        threshold: Override the default anomaly threshold.

    Returns:
        Dict with: is_spike, current_rate, baseline_rate, increase_pct, severity.
    """
    if threshold is None:
        threshold = settings.ANOMALY_ERROR_RATE_THRESHOLD

    try:
        async with get_session() as session:
            repo = EventRepository(session)
            current_counts = await repo.count_by_level(service=service, minutes=minutes)
            baseline_counts = await repo.count_by_level(
                service=service, minutes=minutes * 2
            )

        def _rate(counts: Dict[str, int]) -> float:
            total = sum(counts.values())
            if total == 0:
                return 0.0
            errs = counts.get("ERROR", 0) + counts.get("CRITICAL", 0)
            return errs / total

        current_rate = _rate(current_counts)

        # Derive baseline from the older half of the double window by approximation
        # (we compare current window rate vs. rate over twice the period)
        baseline_rate = _rate(baseline_counts)

        increase_pct = 0.0
        if baseline_rate > 0:
            increase_pct = ((current_rate - baseline_rate) / baseline_rate) * 100.0
        elif current_rate > 0:
            increase_pct = 100.0

        is_spike = current_rate > threshold
        if current_rate >= 0.20:
            severity = "CRITICAL"
        elif current_rate >= 0.10:
            severity = "HIGH"
        elif is_spike:
            severity = "MEDIUM"
        else:
            severity = "LOW"

        return {
            "service": service,
            "is_spike": is_spike,
            "current_rate": round(current_rate, 4),
            "baseline_rate": round(baseline_rate, 4),
            "increase_pct": round(increase_pct, 2),
            "severity": severity,
            "threshold": threshold,
        }
    except Exception as exc:
        logger.error("detect_error_spike_failed", service=service, error=str(exc))
        return {
            "service": service,
            "is_spike": False,
            "current_rate": 0.0,
            "baseline_rate": 0.0,
            "increase_pct": 0.0,
            "severity": "LOW",
            "threshold": threshold,
        }


async def get_top_errors(
    service: Optional[str] = None,
    minutes: int = 30,
    top_n: int = 10,
) -> List[dict]:
    """Get the most frequent error messages.

    Args:
        service: Filter by service. None means all services.
        minutes: Look-back window.
        top_n: Number of top errors to return.

    Returns:
        List of dicts with keys: message, count.
    """
    try:
        async with get_session() as session:
            repo = EventRepository(session)
            return await repo.get_top_errors(
                service=service, minutes=minutes, top_n=top_n
            )
    except Exception as exc:
        logger.error("get_top_errors_failed", service=service, error=str(exc))
        return []


async def find_correlated_events(trace_id: str) -> List[dict]:
    """Find all events sharing a traceId across services (saga correlation).

    Args:
        trace_id: The distributed trace identifier.

    Returns:
        List of log event dicts across all services ordered by time.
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
                    "exception_class": e.exception_class,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                }
                for e in events
            ]
    except Exception as exc:
        logger.error("find_correlated_events_failed", trace_id=trace_id, error=str(exc))
        return []


async def calculate_service_health_score(
    service: str,
    minutes: int = 15,
) -> dict:
    """Calculate a 0-100 health score for a service based on recent log activity.

    Algorithm:
        - Start at 100.
        - Deduct 40 points if error_rate > 20%.
        - Deduct 25 points if error_rate > 10%.
        - Deduct 10 points if error_rate > 5%.
        - Deduct 5 points if error_rate > 1%.
        - Deduct 10 extra points if an exception class was found in top errors.
        - Status: HEALTHY >=80, DEGRADED 50-79, CRITICAL <50.

    Args:
        service: Service name.
        minutes: Look-back window.

    Returns:
        Dict with: service, health_score, error_rate, warn_rate, total_events,
        error_count, status, minutes.
    """
    try:
        rate_data = await calculate_error_rate(service=service, minutes=minutes)
        error_rate = rate_data["error_rate"]
        total = rate_data["total"]
        errors = rate_data["errors"]
        warn_rate = rate_data["warn_rate"]

        score = 100

        if error_rate > 0.20:
            score -= 40
        elif error_rate > 0.10:
            score -= 25
        elif error_rate > 0.05:
            score -= 10
        elif error_rate > 0.01:
            score -= 5

        # Penalty for high warn rate
        if warn_rate > 0.30:
            score -= 10
        elif warn_rate > 0.15:
            score -= 5

        # Check for exception patterns
        top_errors = await get_top_errors(service=service, minutes=minutes, top_n=5)
        has_exception = any(
            "exception" in e.get("message", "").lower()
            or "Exception" in e.get("message", "")
            for e in top_errors
        )
        if has_exception:
            score -= 10

        score = max(0, min(100, score))

        if score >= 80:
            status = "HEALTHY"
        elif score >= 50:
            status = "DEGRADED"
        else:
            status = "CRITICAL"

        return {
            "service": service,
            "health_score": score,
            "error_rate": error_rate,
            "warn_rate": warn_rate,
            "total_events": total,
            "error_count": errors,
            "status": status,
            "minutes": minutes,
        }
    except Exception as exc:
        logger.error(
            "calculate_health_score_failed", service=service, error=str(exc)
        )
        return {
            "service": service,
            "health_score": 0,
            "error_rate": 0.0,
            "warn_rate": 0.0,
            "total_events": 0,
            "error_count": 0,
            "status": "CRITICAL",
            "minutes": minutes,
        }
