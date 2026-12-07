"""操作员认证中间件。

非匿名路由统一要求 HTTP Basic 凭据，覆盖全部 API、文档与静态路由，
避免逐个路由挂依赖时漏配。公开看板与健康检查保持匿名，供外部访问与探针使用。
"""

import base64
import binascii
import hmac
from typing import Any

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import Settings, get_settings

ANONYMOUS_PREFIXES = ("/api/public/", "/health", "/api/health")
CHALLENGE = 'Basic realm="tushare", charset="UTF-8"'


def ensure_auth_configured(settings: Settings) -> None:
    """Fail closed at API startup: production must never serve anonymously.

    仅用于 HTTP 入口。worker/scheduler/maintenance 同样以 APP_ENV=production 运行，
    但它们不对外提供 HTTP 服务，因此不在此校验。
    """
    if settings.app_env == "production" and not settings.auth_enabled:
        raise RuntimeError(
            "APP_ENV=production 时必须配置 AUTH_USERNAME 与 AUTH_PASSWORD，"
            "否则 API 会以匿名可写状态对外提供数据与服务控制能力"
        )


def _header(scope: Scope, name: str) -> str | None:
    for key, value in scope.get("headers", []):
        if key.decode("latin-1").lower() == name:
            return value.decode("latin-1")
    return None


def _parse_basic(header: str | None) -> tuple[str, str] | None:
    if not header:
        return None
    scheme, _, encoded = header.partition(" ")
    if scheme.lower() != "basic" or not encoded:
        return None
    try:
        decoded = base64.b64decode(encoded, validate=True).decode("utf-8")
    except (binascii.Error, UnicodeDecodeError):
        return None
    username, separator, password = decoded.partition(":")
    if not separator:
        return None
    return username, password


class OperatorAuthMiddleware:
    """纯 ASGI 中间件：未配置凭据时放行（生产环境由 Settings 校验拒绝启动）。"""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> Any:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        settings = get_settings()
        method = scope.get("method", "")
        path = scope.get("path", "")

        if (
            not settings.auth_enabled
            or method == "OPTIONS"
            or self._is_anonymous(path)
            or self._is_valid(scope, settings.auth_username, settings.auth_password)
        ):
            return await self.app(scope, receive, send)

        response = JSONResponse(
            {"detail": "需要操作员认证"}, status_code=401, headers={"WWW-Authenticate": CHALLENGE}
        )
        return await response(scope, receive, send)

    @staticmethod
    def _is_anonymous(path: str) -> bool:
        return path == "/health" or path.startswith(ANONYMOUS_PREFIXES)

    @staticmethod
    def _is_valid(scope: Scope, username: str, password: str) -> bool:
        credentials = _parse_basic(_header(scope, "authorization"))
        if credentials is None:
            return False
        given_user, given_password = credentials
        # compare_digest 不接受含非 ASCII 的 str；先编码成 bytes 再比较，
        # 否则一个中文口令就能让请求抛 TypeError 变成 500。
        user_ok = hmac.compare_digest(
            given_user.encode("utf-8"), username.encode("utf-8")
        )
        password_ok = hmac.compare_digest(
            given_password.encode("utf-8"), password.encode("utf-8")
        )
        return user_ok and password_ok
