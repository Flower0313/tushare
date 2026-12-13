"""Opt-in read-only checks through the same HTTP boundary as the UI."""

from math import isclose

import httpx
import pytest

from app.api.dependencies import get_request_executor
from app.core.config import get_settings
from app.core.database import engine
from app.main import app
from app.runtime import build_request_executor

pytestmark = pytest.mark.real_upstream


@pytest.fixture
async def preview(client, monkeypatch):
    if not get_settings().tushare_token:
        pytest.skip("TUSHARE_TOKEN is not configured")

    async def fetch(api, params, fields):
        response = await client.post(
            f"/api/apis/{api}/preview", json={"params": params, "fields": fields}
        )
        assert response.status_code == 200, (api, response.status_code)
        return response.json()

    try:
        async with httpx.AsyncClient(timeout=get_settings().tushare_timeout_seconds) as upstream:
            executor = build_request_executor(upstream)
            monkeypatch.setitem(app.dependency_overrides, get_request_executor, lambda: executor)
            yield fetch
    finally:
        await engine.dispose()


@pytest.mark.parametrize("code", ["000001.SZ", "600519.SH"])
async def test_market_coverage_and_financial_period(preview, code):
    params = {"ts_code": code, "start_date": "20240102", "end_date": "20240119"}
    fields = ["ts_code", "trade_date", "close"]
    daily = await preview("daily", params, fields)
    assert daily["rows_received"] == 14
    assert len({row["trade_date"] for row in daily["rows"]}) == 14
    assert all(row["ts_code"] == code for row in daily["rows"])
    for name in ("daily_basic", "pro_bar"):
        result = await preview(name, params, fields)
        assert result["rows"] == daily["rows"]
    for name in ("daily", "daily_basic", "pro_bar"):
        weekend = await preview(name, {"ts_code": code, "trade_date": "20240928"}, fields)
        assert weekend["rows"] == []
    reports = await preview(
        "income",
        {"ts_code": code, "period": "20231231"},
        ["ts_code", "ann_date", "end_date", "report_type", "total_revenue"],
    )
    assert reports["rows"]
    assert all(row["ts_code"] == code and row["end_date"] == "20231231" for row in reports["rows"])
    assert any(row["total_revenue"] is not None for row in reports["rows"])


async def test_dividend_window_prices_and_volume(preview):
    params = {"ts_code": "000001.SZ", "start_date": "20240603", "end_date": "20240628"}
    keys = ["ts_code", "trade_date"]
    prices = ["open", "high", "low", "close"]
    fields = [*keys, *prices, "vol", "amount"]
    daily = await preview("daily", params, fields)
    factors = await preview("adj_factor", params, [*keys, "adj_factor"])
    by_date = {row["trade_date"]: row["adj_factor"] for row in factors["rows"]}
    assert len(set(by_date.values())) > 1
    assert len(daily["rows"]) == 19
    for adj in ("qfq", "hfq"):
        bars = await preview("pro_bar", {**params, "adj": adj}, fields)
        for raw, bar in zip(daily["rows"], bars["rows"], strict=True):
            for key in [*keys, "vol", "amount"]:
                assert raw[key] == bar[key]
            factor = by_date[raw["trade_date"]]
            if adj == "qfq":
                factor /= by_date[max(by_date)]
            for key in prices:
                assert isclose(raw[key] * factor, bar[key])


async def test_market_snapshot_preview_cap(preview):
    params = {"ts_code": "__ALL__", "trade_date": "20240927"}
    fields = ["ts_code", "trade_date", "close"]
    daily = await preview("daily", params, fields)
    basic = await preview("daily_basic", params, fields)
    assert 4000 < daily["rows_received"] == basic["rows_received"] < 6000
    for result in (daily, basic):
        assert result["rows_returned"] == min(
            get_settings().preview_row_limit, result["rows_received"]
        )
        assert all(row["trade_date"] == params["trade_date"] for row in result["rows"])
