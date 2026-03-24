from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # OpenAI
    OPENAI_API_KEY: str
    OPENAI_MODEL: str = "gpt-4o"
    OPENAI_MINI_MODEL: str = "gpt-4o-mini"

    # Kafka
    KAFKA_BOOTSTRAP_SERVERS: str = "kafka:9092"
    KAFKA_TOPIC_SERVICE_LOGS: str = "service-logs"
    KAFKA_CONSUMER_GROUP: str = "log-agent-group"

    # Database
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://logagent:logagent@postgres:5432/logagent"
    )
    SYNC_DATABASE_URL: str = Field(
        default="postgresql+psycopg2://logagent:logagent@postgres:5432/logagent"
    )

    # Redis
    REDIS_URL: str = "redis://redis:6379"

    # Loki
    LOKI_URL: str = "http://loki:3100"

    # Tuning
    LOG_BATCH_SIZE: int = 50
    LOG_BATCH_INTERVAL_SECONDS: int = 30
    ANALYSIS_INTERVAL_MINUTES: int = 5
    ANOMALY_ERROR_RATE_THRESHOLD: float = 0.05

    # Auth
    JWT_SECRET: str = "change-me-in-production"

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:8080"]

    # App
    APP_ENV: str = "production"
    LOG_LEVEL: str = "INFO"
    # Proxy prefix: set to /log-api when running behind Traefik
    # FastAPI uses this to generate correct openapi.json / docs / redoc URLs
    ROOT_PATH: str = "/log-api"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings: Settings = get_settings()
