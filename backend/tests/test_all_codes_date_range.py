"""全代码模式必须按交易日逐日分片。

线上问题：daily_basic 选"全部代码"+ 2021-01-01~2026-12-07 同步后，每个自然月只剩
最后一天的数据。原因是 date_range 策略按月分片，一次要取一个月全市场行情，
远超 Tushare 单次 6000 行的上限，服务端只回最近 6000 行 —— 正好是月末那一天。
接口文档也明确写了"单次请求最大返回 6000 条数据，可按日线循环提取全部历史"。
"""

from datetime import date
from unittest.mock import AsyncMock

import pytest

from app.models.metadata import ApiParam
from app.services.sync.query import PreparedQuery
from app.services.sync.strategies import DateRangeStrategy, SingleRequestStrategy
from tests.test_schema_manager import metadata


class StubTradeDateSource:
    """按交易日历返回区间内的交易日；传空列表即模拟"日历无覆盖"。"""

    def __init__(self, dates: list[date]) -> None:
        self._dates = dates
        self.calls: list[tuple[date, date]] = []

    async def load(self, start: date, end: date) -> list[date]:
        self.calls.append((start, end))
        return [item for item in self._dates if start <= item <= end]


def daily_basic_metadata():
    record = metadata()
    record.api_name = "daily_basic"
    record.params = [
        ApiParam(
            api_name="daily_basic",
            name="trade_date",
            data_type="str",
            description="交易日期",
            position=2,
        )
    ]
    return record


@pytest.mark.asyncio
async def test_all_codes_date_range_splits_every_trade_date() -> None:
    source = StubTradeDateSource([date(2026, 1, 5), date(2026, 1, 6), date(2026, 2, 2)])
    strategy = DateRangeStrategy(
        {"chunk_unit": "month", "all_codes_mode": "omit"},
        trade_date_source=source,
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                daily_basic_metadata(),
                {"ts_code": "__ALL__", "start_date": "20260101", "end_date": "20260228"},
                ["ts_code"],
            )
        )
    ]

    assert [chunk.params["trade_date"] for chunk in chunks] == [
        "20260105",
        "20260106",
        "20260202",
    ]
    assert all("ts_code" not in chunk.params for chunk in chunks)
    assert all("start_date" not in chunk.params for chunk in chunks)
    assert all("end_date" not in chunk.params for chunk in chunks)


@pytest.mark.asyncio
async def test_all_codes_date_range_falls_back_to_calendar_days_without_calendar() -> None:
    strategy = DateRangeStrategy(
        {"chunk_unit": "month", "all_codes_mode": "omit"},
        trade_date_source=StubTradeDateSource([]),
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                daily_basic_metadata(),
                {"ts_code": "__ALL__", "start_date": "20260101", "end_date": "20260104"},
                ["ts_code"],
            )
        )
    ]

    assert [chunk.params["trade_date"] for chunk in chunks] == [
        "20260101",
        "20260102",
        "20260103",
        "20260104",
    ]


@pytest.mark.asyncio
async def test_all_codes_without_trade_date_param_uses_calendar_days() -> None:
    """公告类接口（无 trade_date 参数）在非交易日也有数据，不能按交易日历切片。

    实测 report_rc 在 2024-01-01（元旦，非交易日）仍返回 270 行；若只遍历交易日，
    周末/节假日公告会被静默丢掉。因此没有 trade_date 的接口必须按自然日逐日下发。
    """
    strategy = DateRangeStrategy(
        {"chunk_unit": "month", "all_codes_mode": "omit"},
        trade_date_source=StubTradeDateSource([date(2026, 1, 5), date(2026, 1, 6)]),
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                metadata(),
                {"ts_code": "__ALL__", "start_date": "20260101", "end_date": "20260105"},
                ["ts_code"],
            )
        )
    ]

    assert [(c.params["start_date"], c.params["end_date"]) for c in chunks] == [
        ("20260101", "20260101"),
        ("20260102", "20260102"),
        ("20260103", "20260103"),
        ("20260104", "20260104"),
        ("20260105", "20260105"),
    ]


@pytest.mark.asyncio
async def test_explicit_codes_keep_monthly_chunks() -> None:
    source = StubTradeDateSource([date(2026, 1, 5)])
    strategy = DateRangeStrategy(
        {"chunk_unit": "month", "all_codes_mode": "omit"},
        trade_date_source=source,
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                daily_basic_metadata(),
                {"ts_code": "000001.SZ", "start_date": "20260115", "end_date": "20260302"},
                ["ts_code"],
            )
        )
    ]

    assert [(c.params["start_date"], c.params["end_date"]) for c in chunks] == [
        ("20260115", "20260131"),
        ("20260201", "20260228"),
        ("20260301", "20260302"),
    ]
    assert all(c.params["ts_code"] == "000001.SZ" for c in chunks)
    assert source.calls == []


@pytest.mark.asyncio
async def test_calendar_failure_degrades_to_daily_chunks() -> None:
    """日历读取失败不能把同步打断，退化为自然日逐日即可。"""
    source = AsyncMock()
    source.load.side_effect = RuntimeError("trade_cal unavailable")
    strategy = DateRangeStrategy(
        {"chunk_unit": "month", "all_codes_mode": "omit"},
        trade_date_source=source,
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                daily_basic_metadata(),
                {"ts_code": "__ALL__", "start_date": "20260101", "end_date": "20260102"},
                ["ts_code"],
            )
        )
    ]

    assert [chunk.params["trade_date"] for chunk in chunks] == ["20260101", "20260102"]


def test_daily_basic_metadata_declares_its_documented_row_cap() -> None:
    """daily_basic 官方写明单次最多 6000 条；缺这个值就没有截断告警。

    重新导入官方文档时曾经把它落成 NULL（`daily` 靠 overrides 补过，`daily_basic` 漏了），
    这里同时校验 effective 与 overrides 两层，避免再次静默丢失。
    """
    import json
    from pathlib import Path

    root = Path(__file__).resolve().parents[1] / "metadata"
    effective = json.loads((root / "effective" / "stock_apis.json").read_text(encoding="utf-8"))
    overrides = json.loads((root / "overrides" / "stock_apis.json").read_text(encoding="utf-8"))

    entry = next(item for item in effective if item["api_name"] == "daily_basic")
    assert entry["row_limit"] == 6000
    assert overrides["daily_basic"]["row_limit"] == 6000
    assert entry["fetch_strategy"]["type"] == "date_range"

    adj = next(item for item in effective if item["api_name"] == "adj_factor")
    assert adj["row_limit"] == 6000
    assert overrides["adj_factor"]["row_limit"] == 6000


def adj_factor_metadata():
    """single 策略 + 全部代码 + 日期区间的代表接口（adj_factor 实测会被截断）。"""
    record = metadata()
    record.api_name = "adj_factor"
    record.params = [
        ApiParam(
            api_name="adj_factor",
            name="ts_code",
            data_type="str",
            description="股票代码",
            constraints={"allow_all": True},
            position=1,
        ),
        ApiParam(
            api_name="adj_factor",
            name="trade_date",
            data_type="str",
            description="交易日期",
            position=2,
        ),
        ApiParam(
            api_name="adj_factor",
            name="start_date",
            data_type="str",
            description="开始日期",
            position=3,
        ),
        ApiParam(
            api_name="adj_factor",
            name="end_date",
            data_type="str",
            description="结束日期",
            position=4,
        ),
    ]
    return record


@pytest.mark.asyncio
async def test_single_request_strategy_splits_all_codes_range_by_trade_date() -> None:
    """single 策略下"全部代码 + 日区间"同样只能发一张请求，必然被 6000 行截断。

    实测 adj_factor 2021-01-01~2021-01-31 只回 6000 行 / 2 个交易日（应为 21 个交易日），
    单日则 4168 行。所以 single 策略也必须逐日下发，而不是原样发一次。
    """
    source = StubTradeDateSource([date(2021, 1, 4), date(2021, 1, 5), date(2021, 1, 6)])
    strategy = SingleRequestStrategy(
        {"type": "single", "code_param": "ts_code", "all_codes_mode": "omit"},
        trade_date_source=source,
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                adj_factor_metadata(),
                {"ts_code": "__ALL__", "start_date": "20210101", "end_date": "20210131"},
                ["ts_code"],
            )
        )
    ]

    assert [chunk.params["trade_date"] for chunk in chunks] == [
        "20210104",
        "20210105",
        "20210106",
    ]
    assert all("ts_code" not in chunk.params for chunk in chunks)
    assert all("start_date" not in chunk.params for chunk in chunks)
    assert all("end_date" not in chunk.params for chunk in chunks)


@pytest.mark.asyncio
async def test_single_request_strategy_keeps_one_request_for_explicit_code() -> None:
    """指定代码时区间数据量有限（单只 6 年约 1500 行），不要拆成上千张请求。"""
    source = StubTradeDateSource([date(2021, 1, 4), date(2021, 1, 5)])
    strategy = SingleRequestStrategy(
        {"type": "single", "code_param": "ts_code", "all_codes_mode": "omit"},
        trade_date_source=source,
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                adj_factor_metadata(),
                {"ts_code": "000001.SZ", "start_date": "20210101", "end_date": "20210131"},
                ["ts_code"],
            )
        )
    ]

    assert len(chunks) == 1
    assert chunks[0].params["ts_code"] == "000001.SZ"
    assert chunks[0].params["start_date"] == "20210101"
    assert source.calls == []


@pytest.mark.asyncio
async def test_single_request_strategy_keeps_one_request_for_single_day() -> None:
    strategy = SingleRequestStrategy(
        {"type": "single", "code_param": "ts_code", "all_codes_mode": "omit"},
        trade_date_source=StubTradeDateSource([date(2021, 1, 4)]),
    )

    chunks = [
        chunk
        async for chunk in strategy.chunks(
            PreparedQuery(
                adj_factor_metadata(),
                {"ts_code": "__ALL__", "start_date": "20210104", "end_date": "20210104"},
                ["ts_code"],
            )
        )
    ]

    assert len(chunks) == 1
    assert chunks[0].params["start_date"] == "20210104"
