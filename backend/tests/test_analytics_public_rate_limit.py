"""公开看板限流必须按客户端隔离，否则单个来源可以打满整个看板的配额。"""

import pytest
from fastapi import HTTPException, Request

from app.api.routes.analytics_public import _rate_limit, _windows


def build_request(host: str) -> Request:
    return Request({"type": "http", "client": (host, 1234)})


@pytest.fixture(autouse=True)
def clear_windows():
    _windows.clear()
    yield
    _windows.clear()


@pytest.mark.asyncio
async def test_same_client_exhausting_its_quota_is_rejected():
    request = build_request("127.0.0.42")

    await _rate_limit(request, "publication-a", limit=1)
    with pytest.raises(HTTPException) as error:
        await _rate_limit(request, "publication-a", limit=1)

    assert error.value.status_code == 429


@pytest.mark.asyncio
async def test_one_client_cannot_exhaust_the_quota_of_another():
    attacker = build_request("127.0.0.66")
    visitor = build_request("127.0.0.42")

    await _rate_limit(attacker, "publication-a", limit=1)
    with pytest.raises(HTTPException):
        await _rate_limit(attacker, "publication-a", limit=1)

    # 同一看板、不同客户端必须仍有配额。
    await _rate_limit(visitor, "publication-a", limit=1)


@pytest.mark.asyncio
async def test_client_total_quota_spans_multiple_publications():
    request = build_request("127.0.0.7")

    with pytest.raises(HTTPException):
        for _ in range(121):
            await _rate_limit(request, f"publication-{_}", limit=60)

    assert sum(len(window) for key, window in _windows.items() if key.startswith("ip:")) == 120
