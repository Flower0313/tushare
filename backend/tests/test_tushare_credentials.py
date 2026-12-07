from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.settings import TushareTokenStatus
from app.services.tushare.credentials import (
    TUSHARE_TOKEN_SECRET_NAME,
    RuntimeSecretCipher,
    TushareCredentialService,
    TushareTokenProvider,
    mask_token,
)


class FakeSecretRepository:
    def __init__(self) -> None:
        self.record = None

    async def get(self, name: str):
        assert name == TUSHARE_TOKEN_SECRET_NAME
        return self.record

    async def upsert(self, name: str, encrypted_value: str) -> None:
        assert name == TUSHARE_TOKEN_SECRET_NAME
        self.record = SimpleNamespace(
            encrypted_value=encrypted_value,
            updated_at=datetime.now(UTC),
        )

    async def delete(self, name: str) -> bool:
        assert name == TUSHARE_TOKEN_SECRET_NAME
        existed = self.record is not None
        self.record = None
        return existed


def build_settings(*, token: str = "environment-token-12345") -> Settings:
    return Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://test:test@localhost/test",
        tushare_token=token,
        runtime_secret_key="unit-test-secret-key",
    )


@pytest.mark.asyncio
async def test_runtime_token_is_encrypted_and_masked_in_status() -> None:
    repository = FakeSecretRepository()
    service = TushareCredentialService(repository, build_settings())  # type: ignore[arg-type]

    status = await service.replace("replacementtoken12345")

    assert status.source == "RUNTIME_OVERRIDE"
    assert status.token_masked == "repl****"
    assert status.token_length == 21
    assert "replacementtoken12345" not in status.token_masked
    assert repository.record is not None
    assert "replacementtoken12345" not in repository.record.encrypted_value


@pytest.mark.asyncio
async def test_restore_uses_environment_token() -> None:
    repository = FakeSecretRepository()
    service = TushareCredentialService(repository, build_settings())  # type: ignore[arg-type]
    await service.replace("replacementtoken12345")

    status = await service.restore_environment()

    assert status.source == "ENVIRONMENT"
    assert status.token_masked == "envi****"
    assert status.token_length == len("environment-token-12345")


@pytest.mark.asyncio
async def test_provider_reads_override_after_cache_invalidation() -> None:
    repository = FakeSecretRepository()
    settings = build_settings()
    provider = TushareTokenProvider(repository, settings, cache_ttl_seconds=60)  # type: ignore[arg-type]
    assert await provider.get_token() == "environment-token-12345"
    repository.record = SimpleNamespace(
        encrypted_value=RuntimeSecretCipher(settings).encrypt("database-token-12345"),
        updated_at=datetime.now(UTC),
    )

    provider.invalidate()

    assert await provider.get_token() == "database-token-12345"


def test_masking_never_reveals_more_than_a_prefix() -> None:
    assert mask_token("") == ""
    assert mask_token("short") == "****"
    assert mask_token("replacementtoken12345") == "repl****"


def test_status_schema_has_no_plaintext_token_field() -> None:
    assert "token" not in TushareTokenStatus.model_fields
    assert "token_masked" in TushareTokenStatus.model_fields



def test_production_requires_a_dedicated_runtime_secret_key():
    with pytest.raises(ValidationError) as error:
        Settings(
            _env_file=None,
            database_url="postgresql+asyncpg://x/y",
            app_env="production",
            auth_username="operator",
            auth_password="correct-horse",
        )

    assert "RUNTIME_SECRET_KEY" in str(error.value)


def test_production_never_derives_the_key_from_the_database_url():
    first = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://alice@host-a/one",
        app_env="production",
        auth_username="operator",
        auth_password="correct-horse",
        runtime_secret_key="dedicated-key",
    )
    # 不同的数据库连接串，只要 RUNTIME_SECRET_KEY 相同，就必须能互相解密，
    # 证明密钥来源与 DATABASE_URL 无关。
    second = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://bob@host-b/two",
        app_env="production",
        auth_username="operator",
        auth_password="correct-horse",
        runtime_secret_key="dedicated-key",
    )

    encrypted = RuntimeSecretCipher(first).encrypt("token-value")

    assert RuntimeSecretCipher(second).decrypt(encrypted) == "token-value"
    assert "dedicated-key" not in repr(first)


def test_non_production_still_allows_the_database_url_fallback():
    settings = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://x/y",
        runtime_secret_key="",
    )
    cipher = RuntimeSecretCipher(settings)

    assert cipher.decrypt(cipher.encrypt("value")) == "value"
