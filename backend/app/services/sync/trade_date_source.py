"""交易日读取：给全代码模式的分片策略提供真实交易日列表。

与 `app/services/scheduler/trade_calendar.py` 读同一张表（`tushare.trade_cal`），
但不做上游补齐、不抛错：失败时返回空列表，由调用方退化为自然日。
同步链路不该因为日历缺覆盖而整体失败。
"""

import logging
from datetime import date

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine

logger = logging.getLogger(__name__)


class PostgresTradeDateSource:
    """Reads exchange-open dates from the local trade calendar."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    async def load(self, start: date, end: date) -> list[date]:
        statement = text(
            "SELECT cal_date, is_open::text FROM tushare.trade_cal "
            "WHERE exchange = 'SSE' AND cal_date BETWEEN :start AND :end "
            "ORDER BY cal_date"
        )
        try:
            async with self._engine.connect() as connection:
                result = await connection.execute(
                    statement,
                    {"start": start.strftime("%Y%m%d"), "end": end.strftime("%Y%m%d")},
                )
                values = result.all()
        except SQLAlchemyError:
            logger.warning("trade_cal unavailable; falling back to calendar days")
            return []
        # A partially populated calendar must not silently shorten a backfill.
        dates = set()
        covered = set()
        for value, is_open in values:
            try:
                day = date.fromisoformat(value)
            except (TypeError, ValueError):
                continue
            if start <= day <= end and is_open in {"1", "0"}:
                covered.add(day)
                if is_open == "1":
                    dates.add(day)
        return sorted(dates) if len(covered) == (end - start).days + 1 else []
