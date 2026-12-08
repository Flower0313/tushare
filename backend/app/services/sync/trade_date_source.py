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
            "SELECT cal_date FROM tushare.trade_cal "
            "WHERE is_open::text = '1' AND cal_date BETWEEN :start AND :end "
            "ORDER BY cal_date"
        )
        try:
            async with self._engine.connect() as connection:
                values = (
                    (
                        await connection.execute(
                            statement,
                            {
                                "start": start.strftime("%Y%m%d"),
                                "end": end.strftime("%Y%m%d"),
                            },
                        )
                    )
                    .scalars()
                    .all()
                )
        except SQLAlchemyError:
            logger.warning("trade_cal unavailable; falling back to calendar days")
            return []
        dates = []
        for value in values:
            try:
                dates.append(date.fromisoformat(f"{value[:4]}-{value[4:6]}-{value[6:8]}"))
            except (TypeError, ValueError):
                continue
        return dates
