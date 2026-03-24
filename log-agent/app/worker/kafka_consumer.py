from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import List, Optional

import structlog
from aiokafka import AIOKafkaConsumer
from aiokafka.errors import KafkaConnectionError, KafkaError
from pydantic import ValidationError

from app.agent.log_agent import analyze_single_event
from app.config.settings import settings
from app.db.database import get_session
from app.db.repositories.event_repo import EventRepository
from app.schemas.models import KafkaLogMessage

logger = structlog.get_logger(__name__)

# Redis publisher is set up lazily after the app starts
_redis_client: Optional[object] = None


def set_redis_client(client: object) -> None:
    global _redis_client
    _redis_client = client


class LogKafkaConsumer:
    """
    Consumes log events from Kafka topic 'service-logs'.

    - Batches events and bulk-inserts to PostgreSQL.
    - Pre-filters: ERROR/CRITICAL events trigger immediate AI triage.
    - Flush threshold: every LOG_BATCH_SIZE events OR LOG_BATCH_INTERVAL_SECONDS.
    - Manual offset commit after each message.
    - Exponential backoff retry on connection failure.
    """

    def __init__(self) -> None:
        self._consumer: Optional[AIOKafkaConsumer] = None
        self._batch: List[dict] = []
        self._batch_lock = asyncio.Lock()
        self._last_flush: datetime = datetime.now(tz=timezone.utc)
        self._running = False

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    async def start(self) -> None:
        """Initialise the AIOKafkaConsumer with retry logic."""
        max_retries = 10
        delay = 2.0
        for attempt in range(1, max_retries + 1):
            try:
                self._consumer = AIOKafkaConsumer(
                    settings.KAFKA_TOPIC_SERVICE_LOGS,
                    bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
                    group_id=settings.KAFKA_CONSUMER_GROUP,
                    auto_offset_reset="latest",
                    enable_auto_commit=False,
                    value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
                    max_poll_records=settings.LOG_BATCH_SIZE,
                    session_timeout_ms=30_000,
                    heartbeat_interval_ms=10_000,
                )
                await self._consumer.start()
                self._running = True
                logger.info(
                    "kafka_consumer_started",
                    topic=settings.KAFKA_TOPIC_SERVICE_LOGS,
                    group=settings.KAFKA_CONSUMER_GROUP,
                )
                return
            except (KafkaConnectionError, KafkaError, Exception) as exc:
                logger.warning(
                    "kafka_consumer_connect_retry",
                    attempt=attempt,
                    max_retries=max_retries,
                    error=str(exc),
                )
                if attempt >= max_retries:
                    logger.error("kafka_consumer_connect_failed_giving_up")
                    raise
                await asyncio.sleep(min(delay * (2 ** (attempt - 1)), 60.0))

    async def consume(self) -> None:
        """Main consume loop. Call this as an asyncio task.

        Spawns a background periodic-flush task so that batched events are
        written to Postgres even when the topic is quiet (no new messages).
        """
        if self._consumer is None:
            await self.start()

        assert self._consumer is not None

        # Background task: flush the batch every LOG_BATCH_INTERVAL_SECONDS
        # regardless of whether new Kafka messages arrive.
        flush_task = asyncio.create_task(
            self._periodic_flush_loop(), name="kafka-periodic-flush"
        )

        try:
            async for msg in self._consumer:
                if not self._running:
                    break
                try:
                    raw_value = msg.value
                    log_msg = KafkaLogMessage(**raw_value)
                    event_dict = log_msg.to_event_dict()

                    async with self._batch_lock:
                        self._batch.append(event_dict)

                    # Immediate triage for high-severity events
                    if log_msg.level in ("ERROR", "CRITICAL"):
                        asyncio.create_task(
                            self._handle_critical_event(log_msg)
                        )

                    # Flush if batch size threshold reached
                    should_flush = False
                    async with self._batch_lock:
                        if len(self._batch) >= settings.LOG_BATCH_SIZE:
                            should_flush = True

                    if should_flush:
                        await self._flush_batch()

                    await self._consumer.commit()
                except ValidationError as exc:
                    logger.warning(
                        "kafka_message_validation_error",
                        offset=msg.offset,
                        error=str(exc),
                    )
                    await self._consumer.commit()
                except Exception as exc:
                    logger.error(
                        "kafka_message_processing_error",
                        offset=msg.offset,
                        error=str(exc),
                    )
        except asyncio.CancelledError:
            logger.info("kafka_consume_loop_cancelled")
        except Exception as exc:
            logger.error("kafka_consume_loop_error", error=str(exc))
        finally:
            flush_task.cancel()
            try:
                await flush_task
            except asyncio.CancelledError:
                pass
            await self._flush_batch()

    async def _periodic_flush_loop(self) -> None:
        """Background coroutine: flush the event batch on a fixed interval.

        This ensures events are persisted even when the Kafka topic is quiet
        and no new messages are arriving to trigger the size-based flush.
        """
        while self._running:
            await asyncio.sleep(settings.LOG_BATCH_INTERVAL_SECONDS)
            await self._flush_batch()

    # ------------------------------------------------------------------
    # Batch management
    # ------------------------------------------------------------------

    async def _flush_batch(self) -> None:
        """Bulk-insert the current batch to PostgreSQL and reset the batch."""
        async with self._batch_lock:
            if not self._batch:
                return
            batch_snapshot = list(self._batch)
            self._batch.clear()
            self._last_flush = datetime.now(tz=timezone.utc)

        try:
            async with get_session() as session:
                repo = EventRepository(session)
                inserted = await repo.bulk_insert(batch_snapshot)
            logger.info("kafka_batch_flushed", count=inserted)
        except Exception as exc:
            logger.error("kafka_batch_flush_failed", error=str(exc))
            # Re-add events to batch on failure so they are not lost
            async with self._batch_lock:
                self._batch = batch_snapshot + self._batch

    # ------------------------------------------------------------------
    # Critical event handling
    # ------------------------------------------------------------------

    async def _handle_critical_event(self, event: KafkaLogMessage) -> None:
        """Immediately triage a critical event with AI and publish to Redis."""
        try:
            event_dict = event.model_dump(by_alias=True)
            triage = await analyze_single_event(event_dict)

            if _redis_client is not None:
                import json as _json

                payload = _json.dumps(
                    {
                        "type": "alert",
                        "payload": {
                            "service": event.service,
                            "level": event.level,
                            "message": event.message[:300],
                            "trace_id": event.traceId,
                            "ai_label": triage.get("ai_label"),
                            "severity": triage.get("severity"),
                            "brief_reason": triage.get("brief_reason"),
                        },
                    }
                )
                await _redis_client.publish("log-insights-live", payload)  # type: ignore[union-attr]

            logger.info(
                "critical_event_triaged",
                service=event.service,
                ai_label=triage.get("ai_label"),
                severity=triage.get("severity"),
            )
        except Exception as exc:
            logger.error(
                "critical_event_triage_failed",
                service=event.service,
                error=str(exc),
            )

    # ------------------------------------------------------------------
    # Shutdown
    # ------------------------------------------------------------------

    async def stop(self) -> None:
        """Graceful shutdown: flush remaining events, then stop the consumer."""
        self._running = False
        await self._flush_batch()
        if self._consumer is not None:
            try:
                await self._consumer.stop()
            except Exception as exc:
                logger.warning("kafka_consumer_stop_error", error=str(exc))
        logger.info("kafka_consumer_stopped")


# Module-level singleton used by the FastAPI lifespan
kafka_consumer = LogKafkaConsumer()
