from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, Generic, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator

# ---------------------------------------------------------------------------
# Kafka ingestion schema
# ---------------------------------------------------------------------------


class KafkaLogMessage(BaseModel):
    """Raw JSON message produced by Spring Boot services to the service-logs topic."""

    model_config = ConfigDict(extra="allow", populate_by_name=True)

    timestamp: Optional[str] = None
    service: str
    level: str
    message: str
    traceId: Optional[str] = Field(default=None, alias="traceId")
    spanId: Optional[str] = Field(default=None, alias="spanId")
    loggerName: Optional[str] = Field(default=None, alias="loggerName")
    threadName: Optional[str] = Field(default=None, alias="threadName")
    exceptionClass: Optional[str] = Field(default=None, alias="exceptionClass")
    stackTrace: Optional[str] = Field(default=None, alias="stackTrace")

    @field_validator("level", mode="before")
    @classmethod
    def normalise_level(cls, v: Any) -> str:
        if isinstance(v, str):
            return v.upper()
        return str(v).upper()

    def to_event_dict(self) -> dict:
        """Convert to the dict format expected by EventRepository.bulk_insert."""
        extra: dict = {}
        raw = self.model_dump(by_alias=False)
        known = {
            "timestamp", "service", "level", "message",
            "traceId", "spanId", "loggerName", "threadName",
            "exceptionClass", "stackTrace",
        }
        for k, v in raw.items():
            if k not in known and v is not None:
                extra[k] = v
        return {
            "service": self.service,
            "level": self.level,
            "message": self.message,
            "trace_id": self.traceId,
            "span_id": self.spanId,
            "logger_name": self.loggerName,
            "thread_name": self.threadName,
            "exception_class": self.exceptionClass,
            "stack_trace": self.stackTrace,
            "extra_fields": extra or None,
        }


# ---------------------------------------------------------------------------
# Log event schemas
# ---------------------------------------------------------------------------


class LogEventCreate(BaseModel):
    service: str
    level: str
    message: str
    trace_id: Optional[str] = None
    span_id: Optional[str] = None
    logger_name: Optional[str] = None
    thread_name: Optional[str] = None
    exception_class: Optional[str] = None
    stack_trace: Optional[str] = None
    extra_fields: Optional[Dict[str, Any]] = None
    ai_label: Optional[str] = None


class LogEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    service: str
    level: str
    message: str
    trace_id: Optional[str] = None
    span_id: Optional[str] = None
    logger_name: Optional[str] = None
    thread_name: Optional[str] = None
    exception_class: Optional[str] = None
    stack_trace: Optional[str] = None
    extra_fields: Optional[Dict[str, Any]] = None
    ai_label: Optional[str] = None
    ai_processed: bool
    created_at: datetime


# ---------------------------------------------------------------------------
# Insight schemas
# ---------------------------------------------------------------------------


class InsightCreate(BaseModel):
    service: Optional[str] = None
    severity: str
    category: str
    title: str
    summary: str
    root_cause: Optional[str] = None
    suggestion: Optional[str] = None
    affected_trace_ids: List[str] = Field(default_factory=list)
    raw_event_count: int = 0
    time_window_start: datetime
    time_window_end: datetime


class InsightRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    service: Optional[str] = None
    severity: str
    category: str
    title: str
    summary: str
    root_cause: Optional[str] = None
    suggestion: Optional[str] = None
    affected_trace_ids: List[str]
    raw_event_count: int
    time_window_start: datetime
    time_window_end: datetime
    is_active: bool
    resolved_at: Optional[datetime] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Health score schemas
# ---------------------------------------------------------------------------


class ServiceHealthScoreRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    service: str
    health_score: int
    error_rate: float
    warn_rate: float
    total_events: int
    error_count: int
    status: str
    last_analysis_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Analysis summary schemas
# ---------------------------------------------------------------------------


class AnalysisSummaryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    window_minutes: int
    summary_text: str
    key_findings: Any
    services_analyzed: List[str]
    total_events_analyzed: int
    critical_count: int
    high_count: int
    created_at: datetime


# ---------------------------------------------------------------------------
# WebSocket schemas
# ---------------------------------------------------------------------------


class WebSocketMessage(BaseModel):
    type: str  # insight | health_update | alert | log_event
    payload: Dict[str, Any]


# ---------------------------------------------------------------------------
# Generic pagination
# ---------------------------------------------------------------------------

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    total: int
    limit: int
    offset: int
    items: List[T]


# ---------------------------------------------------------------------------
# Error response
# ---------------------------------------------------------------------------


class ErrorResponse(BaseModel):
    detail: str
    code: Optional[str] = None
    request_id: Optional[str] = None
