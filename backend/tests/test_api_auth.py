"""操作员认证：所有非公开路由都必须要求凭据，公开看板与健康检查保持匿名。"""

import base64

import pytest
from httpx import ASGITransport, AsyncClient

from app.api.auth import ensure_auth_configured
from app.core.config import Settings, get_settings
from app.main import app


def _basic(username: str, password: str) -> dict[str, str]:
    raw = base64.b64encode(f"{username}:{password}".encode()).decode()
    return {"Authorization": f"Basic {raw}"}


@pytest.fixture
def operator_credentials(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AUTH_USERNAME", "operator")
    monkeypatch.setenv("AUTH_PASSWORD", "correct-horse")
    get_settings.cache_clear()
    yield _basic("operator", "correct-horse")
    get_settings.cache_clear()


@pytest.fixture
async def anon_client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as value:
        yield value


async def test_operator_routes_reject_requests_without_credentials(
    operator_credentials, anon_client
):
    response = await anon_client.get("/openapi.json")

    assert response.status_code == 401
    assert response.headers["www-authenticate"].startswith("Basic")


async def test_operator_routes_reject_wrong_password(operator_credentials, anon_client):
    response = await anon_client.get("/openapi.json", headers=_basic("operator", "wrong"))

    assert response.status_code == 401


async def test_operator_routes_accept_valid_credentials(operator_credentials, anon_client):
    response = await anon_client.get("/openapi.json", headers=operator_credentials)

    assert response.status_code == 200


async def test_health_endpoints_stay_anonymous(operator_credentials, anon_client):
    response = await anon_client.get("/health")

    assert response.status_code == 200


async def test_public_dashboard_routes_stay_anonymous(operator_credentials, anon_client):
    response = await anon_client.get("/api/public/dashboards/does-not-exist")

    assert response.status_code != 401
    assert "www-authenticate" not in response.headers


async def test_non_ascii_credentials_are_rejected_without_crashing(
    operator_credentials, anon_client
):
    """非 ASCII 口令曾让 hmac.compare_digest 抛 TypeError → 500，可被用来探测/打挂。"""
    response = await anon_client.get("/openapi.json", headers=_basic("operator", "密码错误"))

    assert response.status_code == 401


async def test_cors_preflight_is_not_blocked_by_auth(operator_credentials, anon_client):
    response = await anon_client.options(
        "/api/apis",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code != 401


async def test_auth_is_disabled_when_credentials_are_not_configured(anon_client):
    response = await anon_client.get("/openapi.json")

    assert response.status_code == 200


def test_production_refuses_to_start_without_credentials():
    settings = Settings(
        database_url="postgresql+asyncpg://x/y",
        app_env="production",
        runtime_secret_key="dedicated-key",
    )

    with pytest.raises(RuntimeError) as error:
        ensure_auth_configured(settings)

    assert "AUTH_USERNAME" in str(error.value)


def test_development_is_allowed_to_run_without_credentials():
    settings = Settings(database_url="postgresql+asyncpg://x/y")

    ensure_auth_configured(settings)


def test_production_accepts_credentials():
    settings = Settings(
        database_url="postgresql+asyncpg://x/y",
        app_env="production",
        auth_username="operator",
        auth_password="correct-horse",
        runtime_secret_key="dedicated-key",
    )

    ensure_auth_configured(settings)
    assert settings.auth_enabled is True
