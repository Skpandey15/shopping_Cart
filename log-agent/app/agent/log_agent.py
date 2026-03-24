from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any, List, Optional

import structlog
from agents import Agent, Runner, function_tool
from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from app.agent.tools.analysis_tools import (
    calculate_error_rate,
    calculate_service_health_score,
    detect_error_spike,
    find_correlated_events,
    get_top_errors,
)
from app.agent.tools.kafka_tools import fetch_logs_by_trace, fetch_recent_logs_from_db
from app.agent.tools.loki_tools import get_loki_error_stats, query_loki
from app.agent.tools.storage_tools import (
    save_analysis_summary,
    save_insight,
    update_service_health,
)
from app.config.settings import settings

logger = structlog.get_logger(__name__)

# ---------------------------------------------------------------------------
# Wrap all tool functions with @function_tool for the Agents SDK
# ---------------------------------------------------------------------------


@function_tool
async def fetch_recent_logs_from_db_tool(
    service: Optional[str] = None,
    minutes: int = 30,
    level: Optional[str] = None,
    limit: int = 200,
) -> list:
    """Fetch recent log events from the database for AI analysis."""
    return await fetch_recent_logs_from_db(
        service=service, minutes=minutes, level=level, limit=limit
    )


@function_tool
async def fetch_logs_by_trace_tool(trace_id: str) -> list:
    """Fetch all log events for a given traceId across all services."""
    return await fetch_logs_by_trace(trace_id=trace_id)


@function_tool
async def query_loki_tool(
    logql_query: str,
    start_minutes_ago: int = 30,
    limit: int = 200,
) -> list:
    """Execute a LogQL query against Loki and return log entries."""
    return await query_loki(
        logql_query=logql_query,
        start_minutes_ago=start_minutes_ago,
        limit=limit,
    )


@function_tool
async def get_loki_error_stats_tool(service: str, minutes: int = 30) -> dict:
    """Get error statistics from Loki for a service."""
    return await get_loki_error_stats(service=service, minutes=minutes)


@function_tool
async def calculate_error_rate_tool(
    service: Optional[str] = None,
    minutes: int = 30,
) -> dict:
    """Calculate error/warn rates from recent logs in DB."""
    return await calculate_error_rate(service=service, minutes=minutes)


@function_tool
async def detect_error_spike_tool(
    service: str,
    minutes: int = 15,
    threshold: Optional[float] = None,
) -> dict:
    """Detect if error rate exceeds threshold compared to baseline."""
    return await detect_error_spike(
        service=service, minutes=minutes, threshold=threshold
    )


@function_tool
async def get_top_errors_tool(
    service: Optional[str] = None,
    minutes: int = 30,
    top_n: int = 10,
) -> list:
    """Get most frequent error messages."""
    return await get_top_errors(service=service, minutes=minutes, top_n=top_n)


@function_tool
async def find_correlated_events_tool(trace_id: str) -> list:
    """Find all events sharing a traceId across services - saga correlation."""
    return await find_correlated_events(trace_id=trace_id)


@function_tool
async def calculate_service_health_score_tool(
    service: str, minutes: int = 15
) -> dict:
    """Calculate 0-100 health score based on error rate, patterns, anomalies."""
    return await calculate_service_health_score(service=service, minutes=minutes)


@function_tool
async def save_insight_tool(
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
    """Save an AI-generated insight to the database."""
    return await save_insight(
        severity=severity,
        category=category,
        title=title,
        summary=summary,
        window_start=window_start,
        window_end=window_end,
        service=service,
        root_cause=root_cause,
        suggestion=suggestion,
        trace_ids=trace_ids,
        event_count=event_count,
    )


@function_tool
async def update_service_health_tool(
    service: str,
    health_score: int,
    error_rate: float,
    warn_rate: float,
    total: int,
    errors: int,
    status: str,
) -> dict:
    """Update the health score for a service."""
    return await update_service_health(
        service=service,
        health_score=health_score,
        error_rate=error_rate,
        warn_rate=warn_rate,
        total=total,
        errors=errors,
        status=status,
    )


@function_tool
async def save_analysis_summary_tool(
    window_minutes: int,
    summary_text: str,
    key_findings: List[str],
    services: List[str],
    total_events: int,
    critical: int,
    high: int,
) -> dict:
    """Save a periodic analysis summary."""
    return await save_analysis_summary(
        window_minutes=window_minutes,
        summary_text=summary_text,
        key_findings=key_findings,
        services=services,
        total_events=total_events,
        critical=critical,
        high=high,
    )


# ---------------------------------------------------------------------------
# Agent definition
# ---------------------------------------------------------------------------

LOG_ANALYST_AGENT = Agent(
    name="LogAnalystAgent",
    # Use gpt-4o-mini for periodic analysis: 10× higher TPM rate limit (200k vs 30k)
    # and sufficient reasoning capability for log analysis.
    model=settings.OPENAI_MINI_MODEL,
    instructions="""
You are an expert log analyst for an e-commerce microservices system using a
Choreography-based Saga pattern with services: auth-service, api-gateway,
order-service, inventory-service, payment-service.

Your job is to analyze logs and:
1. Identify errors, anomalies, and performance issues
2. Correlate events across services using traceId (saga flows)
3. Detect error rate spikes and unusual patterns
4. Determine root causes with specific details
5. Suggest actionable remediation steps
6. Classify severity: CRITICAL (service down / data loss risk), HIGH (significant errors),
   MEDIUM (degraded performance), LOW (warnings / info)
7. Categorize: SAGA_FAILURE, ERROR_SPIKE, ANOMALY, PERFORMANCE, SECURITY, INFO

Always:
- Reference specific log entries with timestamps
- Link related events by traceId when relevant
- Be concise but thorough in summaries (2-4 sentences max)
- Suggest concrete remediation steps
- Calculate and save health scores for all analyzed services
""",
    tools=[
        fetch_recent_logs_from_db_tool,
        fetch_logs_by_trace_tool,
        query_loki_tool,
        get_loki_error_stats_tool,
        calculate_error_rate_tool,
        detect_error_spike_tool,
        get_top_errors_tool,
        find_correlated_events_tool,
        calculate_service_health_score_tool,
        save_insight_tool,
        update_service_health_tool,
        save_analysis_summary_tool,
    ],
)

# Lightweight agent for single-event quick triage
LOG_TRIAGE_AGENT = Agent(
    name="LogTriageAgent",
    model=settings.OPENAI_MINI_MODEL,
    instructions="""
You are a rapid log event classifier for an e-commerce microservices system.
Given a single log event, classify it with:
- ai_label: one of SAGA_FAILURE, ERROR_SPIKE, ANOMALY, PERFORMANCE, SECURITY, NOISE, INFO
- severity: CRITICAL | HIGH | MEDIUM | LOW
- brief_reason: one sentence explaining your classification

Return a JSON object with these three fields only.
""",
    tools=[find_correlated_events_tool],
)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


@retry(
    retry=retry_if_exception_type(Exception),
    wait=wait_exponential(multiplier=1, min=2, max=30),
    stop=stop_after_attempt(3),
    reraise=True,
)
async def run_periodic_analysis(window_minutes: int = 5) -> str:
    """Run the AI agent for periodic log analysis over the given window.

    Returns the agent's final output string.
    """
    now = datetime.now(tz=timezone.utc)
    prompt = (
        f"Analyze all microservice logs from the last {window_minutes} minutes "
        f"(current UTC time: {now.isoformat()}).\n\n"
        "Steps:\n"
        "1. Calculate error rates for each service (auth-service, api-gateway, "
        "order-service, inventory-service, payment-service)\n"
        f"2. Detect any error spikes above {settings.ANOMALY_ERROR_RATE_THRESHOLD * 100:.1f}% threshold\n"
        "3. Get top 5 errors for any service with issues\n"
        "4. Check for saga failures (correlate by traceId across order/inventory/payment)\n"
        "5. Calculate health scores for all services and save them\n"
        "6. Save individual insights for any HIGH or above severity issues found\n"
        "7. Generate and save an overall analysis summary\n"
    )

    logger.info("periodic_analysis_start", window_minutes=window_minutes)
    try:
        # max_turns=30: agent needs ~15-20 tool calls to analyze 5 services fully
        result = await Runner.run(LOG_ANALYST_AGENT, prompt, max_turns=30)
        output: str = result.final_output or ""
        logger.info("periodic_analysis_complete", window_minutes=window_minutes)
        return output
    except Exception as exc:
        logger.error("periodic_analysis_failed", window_minutes=window_minutes, error=str(exc))
        raise


async def analyze_single_event(log_event: dict) -> dict:
    """Quick AI classification of a single high-priority log event.

    Uses gpt-4o-mini for fast response. Returns the triage dict.
    """
    event_summary = (
        f"Service: {log_event.get('service')}\n"
        f"Level: {log_event.get('level')}\n"
        f"Message: {log_event.get('message', '')[:500]}\n"
        f"TraceId: {log_event.get('trace_id') or log_event.get('traceId')}\n"
        f"ExceptionClass: {log_event.get('exception_class') or log_event.get('exceptionClass')}\n"
    )

    prompt = f"Classify this log event:\n\n{event_summary}"

    try:
        result = await Runner.run(LOG_TRIAGE_AGENT, prompt)
        import json

        raw = result.final_output or "{}"
        # Strip markdown code fences if present
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
        parsed: dict = json.loads(raw)
        return parsed
    except Exception as exc:
        logger.warning(
            "analyze_single_event_failed",
            service=log_event.get("service"),
            error=str(exc),
        )
        return {"ai_label": "NOISE", "severity": "LOW", "brief_reason": "Triage failed."}
