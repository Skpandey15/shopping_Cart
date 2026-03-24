from __future__ import annotations

from datetime import datetime, timezone

import structlog
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.agent.log_agent import run_periodic_analysis
from app.agent.tools.analysis_tools import (
    KNOWN_SERVICES,
    calculate_service_health_score,
)
from app.agent.tools.storage_tools import update_service_health
from app.config.settings import settings

logger = structlog.get_logger(__name__)


class AnalysisScheduler:
    """
    Scheduled AI analysis jobs:
    - Every 5 minutes:  Quick analysis window
    - Every 15 minutes: Medium analysis window
    - Every 60 minutes: Hourly digest
    - Every 10 minutes: Health score refresh for all services

    misfire_grace_time=300 ensures jobs are not silently skipped if the event
    loop is momentarily busy (e.g. during WebSocket/Kafka bursts).
    next_run_time=now on each job fires the first execution immediately on
    startup rather than waiting a full interval.
    """

    def __init__(self) -> None:
        self.scheduler = AsyncIOScheduler(
            timezone="UTC",
            job_defaults={"misfire_grace_time": 300, "coalesce": True},
        )

    def setup_jobs(self) -> None:
        now = datetime.now(tz=timezone.utc)
        self.scheduler.add_job(
            self._run_5min_analysis,
            trigger=IntervalTrigger(minutes=5),
            id="analysis_5min",
            name="5-Minute Log Analysis",
            replace_existing=True,
            max_instances=1,
            next_run_time=now,  # fire immediately on startup
        )
        self.scheduler.add_job(
            self._run_15min_analysis,
            trigger=IntervalTrigger(minutes=15),
            id="analysis_15min",
            name="15-Minute Log Analysis",
            replace_existing=True,
            max_instances=1,
            next_run_time=now,
        )
        self.scheduler.add_job(
            self._run_hourly_digest,
            trigger=IntervalTrigger(hours=1),
            id="analysis_hourly",
            name="Hourly Log Digest",
            replace_existing=True,
            max_instances=1,
        )
        self.scheduler.add_job(
            self._refresh_health_scores,
            trigger=IntervalTrigger(minutes=10),
            id="health_refresh",
            name="Health Score Refresh",
            replace_existing=True,
            max_instances=1,
            next_run_time=now,
        )
        logger.info("scheduler_jobs_configured")

    def start(self) -> None:
        self.setup_jobs()
        self.scheduler.start()
        logger.info("scheduler_started")

    def shutdown(self) -> None:
        if self.scheduler.running:
            self.scheduler.shutdown(wait=False)
        logger.info("scheduler_stopped")

    # ------------------------------------------------------------------
    # Job implementations
    # ------------------------------------------------------------------

    async def _run_5min_analysis(self) -> None:
        logger.info("scheduler_job_start", job="analysis_5min")
        try:
            output = await run_periodic_analysis(window_minutes=5)
            logger.info("scheduler_job_complete", job="analysis_5min", output_len=len(output))
        except Exception as exc:
            logger.error("scheduler_job_error", job="analysis_5min", error=str(exc))

    async def _run_15min_analysis(self) -> None:
        logger.info("scheduler_job_start", job="analysis_15min")
        try:
            output = await run_periodic_analysis(window_minutes=15)
            logger.info("scheduler_job_complete", job="analysis_15min", output_len=len(output))
        except Exception as exc:
            logger.error("scheduler_job_error", job="analysis_15min", error=str(exc))

    async def _run_hourly_digest(self) -> None:
        logger.info("scheduler_job_start", job="analysis_hourly")
        try:
            output = await run_periodic_analysis(window_minutes=60)
            logger.info("scheduler_job_complete", job="analysis_hourly", output_len=len(output))
        except Exception as exc:
            logger.error("scheduler_job_error", job="analysis_hourly", error=str(exc))

    async def _refresh_health_scores(self) -> None:
        logger.info("scheduler_job_start", job="health_refresh")
        refreshed = 0
        for service in KNOWN_SERVICES:
            try:
                score_data = await calculate_service_health_score(
                    service=service, minutes=10
                )
                await update_service_health(
                    service=service,
                    health_score=score_data["health_score"],
                    error_rate=score_data["error_rate"],
                    warn_rate=score_data["warn_rate"],
                    total=score_data["total_events"],
                    errors=score_data["error_count"],
                    status=score_data["status"],
                )
                refreshed += 1
            except Exception as exc:
                logger.error(
                    "health_refresh_service_failed", service=service, error=str(exc)
                )
        logger.info("scheduler_job_complete", job="health_refresh", refreshed=refreshed)


# Module-level singleton used by the FastAPI lifespan
scheduler = AnalysisScheduler()
