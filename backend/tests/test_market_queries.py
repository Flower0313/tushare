from datetime import date
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.core.exceptions import MetadataError, TushareResponseError
from app.schemas.tushare import TushareQueryResult
from app.services.sync.query import PreparedQuery, validate_market_params
from app.services.sync.strategies import QueryStrategyFactory
from app.services.sync.trade_date_source import PostgresTradeDateSource
from app.services.sync.transformer import DataTransformer
from app.services.tushare.executor import RetryPolicy, TushareRequestExecutor
from tests.test_schema_manager import metadata


@pytest.mark.parametrize("name", ["daily", "daily_basic"])
async def test_split_selection_at_month_boundary(name):
    record = metadata()
    record.api_name = name
    record.fetch_strategy = {"type": "date_range", "chunk_unit": "month"}
    strategy = QueryStrategyFactory(max_pages=5, code_source=AsyncMock()).create(record)
    params = {
        "ts_code": "000001.SZ,600519.SH,000001.SZ",
        "start_date": "20240229",
        "end_date": "20240301",
    }
    query = PreparedQuery(record, params, ["close"])
    parts = [chunk.params async for chunk in strategy.chunks(query)]
    assert parts == [
        {"ts_code": code, "start_date": day, "end_date": day}
        for code in ("000001.SZ", "600519.SH")
        for day in ("20240229", "20240301")
    ]


@pytest.mark.parametrize(
    ("name", "params"),
    [
        ("daily", {"trade_date": "20230229"}),
        ("daily_basic", {"start_date": "20250302", "end_date": "20250301"}),
        ("pro_bar", {"adj": "qff"}),
        ("income", {"period": "202491"}),
        ("daily", {"trade_date": "20240101", "start_date": "20240102"}),
        ("daily_basic", {"ts_code": "__ALL__,000001.SZ"}),
    ],
)
def test_reject_bad_market_params(name, params):
    with pytest.raises(MetadataError):
        validate_market_params(name, params)


async def composite(factors, adj="qfq"):
    record = metadata()
    record.api_name = "pro_bar"
    record.fetch_strategy = {"handler": "a_share_pro_bar"}
    keys = ["ts_code", "trade_date"]
    daily = TushareQueryResult(
        fields=[*keys, "close", "vol"],
        items=[
            ["000001.SZ", "20240603", 12, 200],
            ["000001.SZ", "20240531", 16, 50],
        ],
    )
    factor = TushareQueryResult(fields=[*keys, "adj_factor"], items=factors)
    client = AsyncMock()
    client.query.side_effect = [daily, factor]
    executor = TushareRequestExecutor(
        client=client,
        transformer=DataTransformer(),
        rate_limiter=AsyncMock(),
        retry_policy=RetryPolicy(max_attempts=1),
    )
    return await executor.execute(PreparedQuery(record, {"adj": adj}, daily.fields))


@pytest.mark.parametrize("bad", [None, 0, -1, "nan", "oops"])
async def test_never_mix_adjusted_and_unadjusted_prices(bad):
    with pytest.raises(TushareResponseError):
        await composite([["000001.SZ", "20240603", 2], ["000001.SZ", "20240531", bad]])


@pytest.mark.parametrize(("mode", "prices"), [("qfq", [12, 8]), ("hfq", [24, 16])])
async def test_adjustment_by_date_preserves_volume(mode, prices):
    result = await composite([["000001.SZ", "20240531", 1], ["000001.SZ", "20240603", 2]], mode)
    assert [row["close"] for row in result.rows] == prices
    assert [row["vol"] for row in result.rows] == [200, 50]


@pytest.mark.parametrize("missing", [False, True])
async def test_calendar_requires_continuous_coverage(missing):
    engine = MagicMock()
    connection = AsyncMock()
    engine.connect.return_value.__aenter__.return_value = connection
    result = MagicMock()
    values = [("20240927", "1"), ("20240928", "0"), ("20240929", "0")]
    result.all.return_value = values[:-1] if missing else values
    connection.execute.return_value = result
    source = PostgresTradeDateSource(engine)
    start = date(2024, 9, 27)
    days = await source.load(start, date(2024, 9, 29))
    assert days == ([] if missing else [start])


@pytest.mark.parametrize(
    "factors",
    [
        [["000001.SZ", "20240603", 2]],
        [["000001.SZ", "20240603", 2], ["000001.SZ", "20240603", 4]],
        [["000001.SZ", "20240603", 2], ["600519.SH", "20240531", 3]],
    ],
)
async def test_missing_duplicate_or_wrong_code_factor_rejected(factors):
    with pytest.raises(TushareResponseError):
        await composite(factors)


async def test_income_market_selection_keeps_period_and_announcement_window():
    record = metadata()
    record.api_name = "income"
    record.fetch_strategy = {
        "type": "date_and_code",
        "order": "code_first",
        "date": {"chunk_unit": "month"},
        "code": {"param": "ts_code", "batch_size": 1},
    }
    strategy = QueryStrategyFactory(max_pages=5, code_source=AsyncMock()).create(record)
    params = {
        "ts_code": "000001.SZ,600519.SH",
        "period": "20231231",
        "start_date": "20240315",
        "end_date": "20240403",
    }
    query = PreparedQuery(record, params, ["ts_code", "end_date"])
    parts = [chunk.params async for chunk in strategy.chunks(query)]
    assert parts == [
        {"ts_code": code, "start_date": start, "end_date": end, "period": "20231231"}
        for code in ("000001.SZ", "600519.SH")
        for start, end in (("20240315", "20240331"), ("20240401", "20240403"))
    ]
