from __future__ import annotations

import time
from typing import Any, Dict, List, Optional

import httpx
import structlog

from app.config.settings import settings

logger = structlog.get_logger(__name__)

_HTTP_TIMEOUT = 15.0


async def query_loki(
    logql_query: str,
    start_minutes_ago: int = 30,
    limit: int = 200,
) -> List[dict]:
    """Execute a LogQL query against Loki and return log entries.

    Args:
        logql_query: A valid LogQL stream selector + pipeline, e.g.
                     '{service="order-service"} |= "ERROR"'
        start_minutes_ago: How far back to query (in minutes from now).
        limit: Maximum number of log lines to return.

    Returns:
        List of log entry dicts with keys: timestamp, labels, message.
    """
    now_ns = int(time.time() * 1e9)
    start_ns = now_ns - int(start_minutes_ago * 60 * 1e9)

    params = {
        "query": logql_query,
        "start": str(start_ns),
        "end": str(now_ns),
        "limit": str(limit),
        "direction": "backward",
    }

    try:
        async with httpx.AsyncClient(timeout=_HTTP_TIMEOUT) as client:
            response = await client.get(
                f"{settings.LOKI_URL}/loki/api/v1/query_range",
                params=params,
            )
            response.raise_for_status()
            data: Dict[str, Any] = response.json()

        results: List[dict] = []
        for stream in data.get("data", {}).get("result", []):
            labels = stream.get("stream", {})
            for ts_str, line in stream.get("values", []):
                results.append(
                    {
                        "timestamp": ts_str,
                        "labels": labels,
                        "message": line,
                    }
                )
        logger.debug("loki_query_success", query=logql_query, returned=len(results))
        return results
    except httpx.HTTPStatusError as exc:
        logger.error(
            "loki_query_http_error",
            status=exc.response.status_code,
            query=logql_query,
        )
        return []
    except Exception as exc:
        logger.error("loki_query_failed", query=logql_query, error=str(exc))
        return []


async def get_loki_error_stats(service: str, minutes: int = 30) -> dict:
    """Get error statistics from Loki for a given service.

    Args:
        service: Service name label as stored in Loki.
        minutes: Look-back window in minutes.

    Returns:
        Dict with keys: service, total_lines, error_lines, warn_lines,
        error_rate, sample_errors (up to 5 recent error messages).
    """
    error_query = f'{{service="{service}"}} |= "ERROR"'
    warn_query = f'{{service="{service}"}} |= "WARN"'
    all_query = f'{{service="{service}"}}'

    try:
        async with httpx.AsyncClient(timeout=_HTTP_TIMEOUT) as client:
            error_resp, warn_resp, all_resp = await _gather_loki_counts(
                client, [error_query, warn_query, all_query], minutes
            )

        error_lines = len(error_resp)
        warn_lines = len(warn_resp)
        total_lines = len(all_resp)
        error_rate = error_lines / total_lines if total_lines else 0.0

        sample_errors = [e["message"][:200] for e in error_resp[:5]]

        return {
            "service": service,
            "total_lines": total_lines,
            "error_lines": error_lines,
            "warn_lines": warn_lines,
            "error_rate": round(error_rate, 4),
            "sample_errors": sample_errors,
            "minutes": minutes,
        }
    except Exception as exc:
        logger.error("loki_error_stats_failed", service=service, error=str(exc))
        return {
            "service": service,
            "total_lines": 0,
            "error_lines": 0,
            "warn_lines": 0,
            "error_rate": 0.0,
            "sample_errors": [],
            "minutes": minutes,
        }


async def _gather_loki_counts(
    client: httpx.AsyncClient,
    queries: List[str],
    minutes: int,
) -> List[List[dict]]:
    """Run multiple Loki queries sequentially and return results."""
    results = []
    for q in queries:
        results.append(await query_loki(q, start_minutes_ago=minutes, limit=500))
    return results
