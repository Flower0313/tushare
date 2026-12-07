"""日志脱敏：敏感配置项不得以明文进入日志。"""

import logging

from app.core.config import Settings
from app.core.logging import SENSITIVE_KEYS, log_startup_configuration, redact


def test_newly_added_secrets_are_covered_by_the_redaction_set():
    for key in (
        "runtime_secret_key",
        "analytics_read_database_url",
        "public_cookie_secret",
        "auth_password",
        "database_url",
        "tushare_token",
    ):
        assert key in SENSITIVE_KEYS


def test_redact_masks_nested_secret_values():
    payload = {
        "runtime_secret_key": "k-123",
        "nested": {"auth_password": "p-456", "log_level": "INFO"},
        "items": [{"database_url": "postgresql://secret"}],
    }

    redacted = redact(payload)

    assert redacted["runtime_secret_key"] == "***REDACTED***"
    assert redacted["nested"]["auth_password"] == "***REDACTED***"
    assert redacted["nested"]["log_level"] == "INFO"
    assert redacted["items"][0]["database_url"] == "***REDACTED***"


def test_startup_configuration_is_logged_without_secrets(caplog):
    settings = Settings(
        database_url="postgresql+asyncpg://alice:hunter2@host/db",
        tushare_token="supersecrettoken1234567890",
        runtime_secret_key="key-material",
        auth_username="operator",
        auth_password="correct-horse",
    )

    with caplog.at_level(logging.INFO):
        log_startup_configuration(settings)

    emitted = caplog.text
    assert "hunter2" not in emitted
    assert "supersecrettoken" not in emitted
    assert "key-material" not in emitted
    assert "correct-horse" not in emitted
    assert "***REDACTED***" in emitted
