from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, HttpUrl, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Application configuration loaded only from environment or the root .env file."""

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Tushare Data Platform"
    app_env: Literal["development", "test", "production"] = "development"
    api_v1_prefix: str = "/api"
    database_url: str
    analytics_read_database_url: str = Field(default="", repr=False)
    analytics_allowed_schemas: str = "tushare,analytics,public"
    analytics_sql_statement_timeout_ms: int = Field(default=10000, ge=1000, le=30000)
    analytics_sql_lock_timeout_ms: int = Field(default=1000, ge=100, le=5000)
    public_app_base_url: str = ""
    public_cookie_secret: str = Field(default="", repr=False)
    tushare_token: str = Field(default="", repr=False)
    runtime_secret_key: str = Field(default="", repr=False)
    tushare_api_base_url: HttpUrl = HttpUrl("https://api.tushare.pro")
    tushare_timeout_seconds: float = Field(default=30.0, gt=0, le=120)
    preview_row_limit: int = Field(default=100, gt=0, le=1000)
    pagination_max_pages: int = Field(default=1000, gt=0, le=10000)
    tushare_retry_max_attempts: int = Field(default=3, gt=0, le=10)
    tushare_retry_initial_delay: float = Field(default=1.0, ge=0, le=60)
    tushare_retry_max_delay: float = Field(default=30.0, ge=0, le=300)
    tushare_retry_backoff_multiplier: float = Field(default=2.0, ge=1, le=10)
    tushare_retry_jitter: float = Field(default=0.25, ge=0, le=5)
    tushare_global_rate_requests: int = Field(default=180, gt=0)
    tushare_global_rate_period_seconds: float = Field(default=60.0, gt=0)
    worker_poll_interval_seconds: float = Field(default=1.0, gt=0, le=60)
    execution_stale_timeout_seconds: int = Field(default=600, ge=60, le=86400)
    execution_recovery_policy: Literal["MANUAL", "REQUEUE", "FAIL"] = "MANUAL"
    execution_max_recovery_attempts: int = Field(default=2, ge=0, le=10)
    run_embedded_worker: bool = False
    scheduler_poll_interval_seconds: float = Field(default=15.0, gt=0, le=300)
    scheduler_misfire_grace_seconds: int = Field(default=60, ge=0, le=86400)
    delete_preview_ttl_seconds: int = Field(default=600, ge=60, le=3600)
    delete_batch_threshold: int = Field(default=50000, ge=1)
    delete_batch_size: int = Field(default=10000, ge=100, le=100000)
    database_statement_timeout_ms: int = Field(default=120000, ge=1000, le=3600000)
    sql_task_allowed_schemas: str = "analytics,public"
    maintenance_poll_interval_seconds: float = Field(default=15.0, gt=0, le=300)
    maintenance_staging_cleanup_interval_seconds: int = Field(default=300, ge=10)
    maintenance_calendar_interval_seconds: int = Field(default=3600, ge=60)
    staging_ttl_seconds: int = Field(default=86400, ge=300)
    staging_orphan_grace_seconds: int = Field(default=3600, ge=60)
    replace_dataset_ttl_seconds: int = Field(default=172800, ge=600)
    service_heartbeat_interval_seconds: float = Field(default=10.0, gt=0, le=60)
    service_heartbeat_stale_seconds: int = Field(default=45, ge=10, le=600)
    graceful_shutdown_timeout_seconds: float = Field(default=30.0, gt=0, le=300)
    trade_calendar_bootstrap_start_year: int = Field(default=2010, ge=1990, le=2100)
    trade_calendar_future_days: int = Field(default=730, ge=90, le=3660)
    trade_calendar_warning_days: int = Field(default=365, ge=1, le=3660)
    trade_calendar_critical_days: int = Field(default=90, ge=1, le=3650)
    upstream_health_retention_days: int = Field(default=30, ge=1, le=3650)
    upstream_health_archive_interval_seconds: int = Field(default=86400, ge=60)
    production_validation_max_submissions: int = Field(default=100, ge=1, le=1000)
    circuit_breaker_failure_threshold: int = Field(default=5, ge=1, le=100)
    circuit_breaker_reset_seconds: int = Field(default=30, ge=1, le=3600)
    cors_origins: str = "http://localhost:5173"
    log_level: str = "INFO"
    auth_username: str = ""
    auth_password: str = Field(default="", repr=False)

    @model_validator(mode="after")
    def _require_runtime_secret_in_production(self) -> "Settings":
        # HTTP 认证由 API 入口单独校验：worker/scheduler/maintenance 同样以
        # APP_ENV=production 运行，但它们不提供 HTTP 服务，不该被要求配置账号。
        if self.app_env == "production" and not self.runtime_secret_key.strip():
            raise ValueError(
                "APP_ENV=production 时必须配置 RUNTIME_SECRET_KEY："
                "否则运行期凭据会退化为以 DATABASE_URL 派生密钥，"
                "数据库口令一旦轮换将使已存的 Tushare Token 密文永久失效"
            )
        return self

    @property
    def auth_enabled(self) -> bool:
        return bool(self.auth_username.strip() and self.auth_password)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def sql_task_allowed_schema_list(self) -> list[str]:
        return [
            schema.strip()
            for schema in self.sql_task_allowed_schemas.split(",")
            if schema.strip()
        ]

    @property
    def analytics_allowed_schema_list(self) -> list[str]:
        return [
            schema.strip()
            for schema in self.analytics_allowed_schemas.split(",")
            if schema.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
