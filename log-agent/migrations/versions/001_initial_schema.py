"""Initial schema - log_events, insights, service_health_scores, analysis_summaries

Revision ID: 001
Revises:
Create Date: 2024-01-01 00:00:00.000000

"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # -----------------------------------------------------------------------
    # log_events
    # -----------------------------------------------------------------------
    op.create_table(
        "log_events",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("service", sa.String(100), nullable=False),
        sa.Column("level", sa.String(20), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("trace_id", sa.String(100), nullable=True),
        sa.Column("span_id", sa.String(100), nullable=True),
        sa.Column("logger_name", sa.String(255), nullable=True),
        sa.Column("thread_name", sa.String(255), nullable=True),
        sa.Column("exception_class", sa.String(255), nullable=True),
        sa.Column("stack_trace", sa.Text(), nullable=True),
        sa.Column("extra_fields", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("ai_label", sa.String(100), nullable=True),
        sa.Column("ai_processed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_log_events_service", "log_events", ["service"])
    op.create_index("ix_log_events_trace_id", "log_events", ["trace_id"])
    op.create_index("ix_log_events_created_at", "log_events", ["created_at"])
    op.create_index("ix_log_events_level", "log_events", ["level"])
    op.create_index(
        "ix_log_events_ai_processed",
        "log_events",
        ["ai_processed"],
        postgresql_where=sa.text("ai_processed = false"),
    )

    # -----------------------------------------------------------------------
    # insights
    # -----------------------------------------------------------------------
    op.create_table(
        "insights",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("service", sa.String(100), nullable=True),
        sa.Column("severity", sa.String(20), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("title", sa.String(500), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("root_cause", sa.Text(), nullable=True),
        sa.Column("suggestion", sa.Text(), nullable=True),
        sa.Column(
            "affected_trace_ids",
            postgresql.ARRAY(sa.String()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column("raw_event_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("time_window_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("time_window_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_insights_service", "insights", ["service"])
    op.create_index("ix_insights_severity", "insights", ["severity"])
    op.create_index("ix_insights_is_active", "insights", ["is_active"])
    op.create_index("ix_insights_created_at", "insights", ["created_at"])

    # -----------------------------------------------------------------------
    # service_health_scores
    # -----------------------------------------------------------------------
    op.create_table(
        "service_health_scores",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("service", sa.String(100), nullable=False, unique=True),
        sa.Column("health_score", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("error_rate", sa.Float(), nullable=False, server_default="0"),
        sa.Column("warn_rate", sa.Float(), nullable=False, server_default="0"),
        sa.Column("total_events", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="HEALTHY"),
        sa.Column(
            "last_analysis_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_service_health_scores_service", "service_health_scores", ["service"])

    # -----------------------------------------------------------------------
    # analysis_summaries
    # -----------------------------------------------------------------------
    op.create_table(
        "analysis_summaries",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("window_minutes", sa.Integer(), nullable=False),
        sa.Column("summary_text", sa.Text(), nullable=False),
        sa.Column(
            "key_findings",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column(
            "services_analyzed",
            postgresql.ARRAY(sa.String()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column(
            "total_events_analyzed", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column("critical_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("high_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_analysis_summaries_created_at", "analysis_summaries", ["created_at"])


def downgrade() -> None:
    op.drop_table("analysis_summaries")
    op.drop_table("service_health_scores")
    op.drop_table("insights")
    op.drop_table("log_events")
