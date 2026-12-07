import logging
from typing import Any

from app.core.config import Settings, get_settings

SENSITIVE_KEYS = {
    "token",
    "tushare_token",
    "password",
    "database_url",
    "analytics_read_database_url",
    "runtime_secret_key",
    "public_cookie_secret",
    "auth_password",
}

_REDACTED = "***REDACTED***"


def redact(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            key: _REDACTED if str(key).lower() in SENSITIVE_KEYS else redact(item)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [redact(item) for item in value]
    return value


def configure_logging() -> None:
    logging.basicConfig(
        level=get_settings().log_level.upper(),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )


def log_startup_configuration(settings: Settings) -> None:
    """Emit the effective configuration once at startup, with secrets masked.

    Without a call site the redaction helper is dead code; a single sanitised
    startup line is how operators actually confirm what the process loaded.
    """
    values = settings.model_dump()
    values.pop("tushare_token", None)
    logging.getLogger(__name__).info(
        "startup configuration: %s", redact(values)
    )
