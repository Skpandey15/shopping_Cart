from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from typing import AsyncGenerator

import redis.asyncio as aioredis
import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from app.api.middleware import (
    RequestIDMiddleware,
    StructuredLoggingMiddleware,
    global_exception_handler,
)
from app.api.routers import analytics, health_scores, insights, log_events, websocket
from app.config.settings import settings
from app.db.database import create_all_tables, dispose_engine
from app.worker.kafka_consumer import kafka_consumer, set_redis_client as consumer_set_redis
from app.worker.scheduler import scheduler

logger = structlog.get_logger(__name__)

# ---------------------------------------------------------------------------
# Structlog configuration
# ---------------------------------------------------------------------------
import logging

import structlog

structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.JSONRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(
        logging.getLevelName(settings.LOG_LEVEL)
    ),
    logger_factory=structlog.PrintLoggerFactory(),
    cache_logger_on_first_use=True,
)


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # ---- Startup ----
    logger.info("app_startup_begin")

    # Initialise database tables (idempotent in production; use Alembic instead)
    try:
        await create_all_tables()
    except Exception as exc:
        logger.warning("db_create_tables_skipped", reason=str(exc))

    # Connect to Redis
    redis_client = None
    try:
        redis_client = aioredis.from_url(
            settings.REDIS_URL, encoding="utf-8", decode_responses=True
        )
        await redis_client.ping()
        logger.info("redis_connected", url=settings.REDIS_URL)
        consumer_set_redis(redis_client)
        websocket.set_redis_client(redis_client)
    except Exception as exc:
        logger.warning("redis_unavailable", error=str(exc))

    # Start Kafka consumer as a background task
    kafka_task = asyncio.create_task(kafka_consumer.consume(), name="kafka-consumer")
    logger.info("kafka_consumer_task_started")

    # Start APScheduler
    scheduler.start()

    logger.info("app_startup_complete")

    yield  # Application is running

    # ---- Shutdown ----
    logger.info("app_shutdown_begin")

    scheduler.shutdown()

    kafka_task.cancel()
    try:
        await kafka_task
    except asyncio.CancelledError:
        pass
    await kafka_consumer.stop()

    if redis_client is not None:
        await redis_client.aclose()

    await dispose_engine()
    logger.info("app_shutdown_complete")


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Log Intelligence API",
    description="AI-powered log analysis for e-commerce microservices",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    # root_path tells FastAPI it is mounted at /log-api behind Traefik.
    # This makes openapi.json, /docs, /redoc all resolve correctly
    # when accessed via https://host/log-api/*
    root_path=settings.ROOT_PATH,
)

# Exception handler
app.add_exception_handler(Exception, global_exception_handler)  # type: ignore[arg-type]

# Middlewares (added in reverse order of execution)
app.add_middleware(StructuredLoggingMiddleware)
app.add_middleware(RequestIDMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Prometheus metrics
Instrumentator().instrument(app).expose(app, endpoint="/metrics")

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

API_PREFIX = "/api/v1"

app.include_router(insights.router, prefix=API_PREFIX)
app.include_router(health_scores.router, prefix=API_PREFIX)
app.include_router(log_events.router, prefix=API_PREFIX)
app.include_router(analytics.router, prefix=API_PREFIX)
app.include_router(websocket.router)  # WebSocket at /ws/live (no versioned prefix)


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------


@app.get("/health", tags=["System"])
async def health_check() -> dict:
    return {
        "status": "ok",
        "service": "log-agent",
        "version": "1.0.0",
        "kafka_consumer_running": kafka_consumer._running,
        "scheduler_running": scheduler.scheduler.running,
    }
